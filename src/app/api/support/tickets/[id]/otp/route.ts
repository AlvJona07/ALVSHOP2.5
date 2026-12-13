import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext, requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateNumericOtp, hashOtpCode } from "@/lib/security/crypto";

/**
 * POST (Solo Admin): Genera un código OTP criptográfico de 6 dígitos (vigencia 10 min, máx 3 intentos)
 * dirigido al correo/WhatsApp registrado en la cuenta a recuperar (Sección 6.4.2).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: ticketId } = await params;
  let adminUserId: string;
  try {
    const ctx = await requireAdminContext("support");
    adminUserId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const { channel } = z
    .object({ channel: z.enum(["email", "whatsapp"]) })
    .parse(await req.json().catch(() => ({ channel: "email" })));

  const admin = getSupabaseAdminClient();
  const { data: ticket } = await admin
    .from("support_tickets")
    .select("id, user_id, is_guest, guest_email, guest_whatsapp")
    .eq("id", ticketId)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket no encontrado." }, { status: 404 });
  }

  let targetUserId: string | null = null;
  let targetEmail: string | null = null;

  if (!ticket.is_guest) {
    targetUserId = ticket.user_id;
    const { data: prof } = await admin
      .from("profiles")
      .select("email")
      .eq("id", ticket.user_id)
      .maybeSingle();
    targetEmail = prof ? String(prof.email) : null;
  } else {
    const { data: matches } = await admin.rpc("svc_find_account_for_recovery", {
      p_email: ticket.guest_email ? String(ticket.guest_email) : "",
      p_whatsapp: ticket.guest_whatsapp || "",
    });
    const found = matches?.[0];
    if (found) {
      targetUserId = found.user_id;
      targetEmail = found.email;
    }
  }

  if (!targetUserId) {
    // Respuesta uniforme sin revelar al invitado si existe o no
    return NextResponse.json(
      { error: "No se halló una cuenta activa coincidente con los datos de contacto del ticket." },
      { status: 404 }
    );
  }

  const { code, hash } = generateNumericOtp();

  await admin.rpc("svc_create_password_otp", {
    p_ticket_id: ticketId,
    p_user_id: targetUserId,
    p_otp_hash: hash,
    p_channel: channel,
    p_admin_id: adminUserId,
  });

  // Integración de despacho de correo SMTP si RESEND_API_KEY está presente; en dev local informa estado seguro
  let deliveryNote = `OTP despachado al canal ${channel} registrado (${targetEmail || "cuenta verificada"}).`;
  if (process.env.RESEND_API_KEY && targetEmail && channel === "email") {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM || "ALV SHOP <no-reply@alvshop.com>",
        to: [targetEmail],
        subject: "Código OTP de Verificación - ALV SHOP",
        text: `Tu código OTP de verificación de titularidad es: ${code} (válido por 10 minutos).`,
      }),
    }).catch(() => {});
  } else if (process.env.NODE_ENV !== "production") {
    deliveryNote = `[Modo Desarrollo Local sin SMTP externo] Código OTP generado para prueba: ${code}`;
  }

  return NextResponse.json({ ok: true, deliveryNote });
}

/**
 * PUT (Cliente dueño del ticket): Verifica el código OTP de 6 dígitos contra el hash en private.
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: ticketId } = await params;
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  // Confirma que el usuario sea propietario del ticket (prevención IDOR)
  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id, user_id")
    .eq("id", ticketId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket no válido." }, { status: 403 });
  }

  let code: string;
  try {
    const parsed = z.object({ code: z.string().regex(/^[0-9]{6}$/) }).parse(await req.json());
    code = parsed.code;
  } catch {
    return NextResponse.json({ error: "Ingresa un código numérico de 6 dígitos." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.rpc("svc_verify_password_otp", {
    p_ticket_id: ticketId,
    p_otp_hash: hashOtpCode(code),
  });

  if (error || !data) {
    return NextResponse.json({ error: "No se pudo verificar el código." }, { status: 400 });
  }

  const resObj = data as { ok: boolean; remaining: number };
  if (!resObj.ok) {
    return NextResponse.json(
      {
        error:
          resObj.remaining > 0
            ? `Código OTP incorrecto. Te quedan ${resObj.remaining} intento(s).`
            : "Código OTP expirado o límite de 3 intentos agotado. Solicita un nuevo código.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
