import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedContext, requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/redis/store";
import { getClientIp, mapSafeBusinessError } from "@/lib/security/csrf";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { sanitizePlainText } from "@/lib/security/sanitize";
import {
  DEFAULT_EVENTS_CONFIG,
  getNotificationSettings,
  interpolatePushTemplate,
  sendPushToAdmins,
} from "@/lib/push/webpush";
import { broadcastRealtimeEvent } from "@/lib/supabase/realtime-broadcast";

export async function GET(req: NextRequest) {
  const isAdminQuery = req.nextUrl.searchParams.get("admin") === "1";

  if (isAdminQuery) {
    try {
      await requireAdminContext("support");
      const admin = getSupabaseAdminClient();
      const { data } = await admin
        .from("support_tickets")
        .select(
          "id, ticket_number, user_id, is_guest, guest_email, guest_whatsapp, reason, status, otp_verified_at, unread_admin, last_message_at, profiles!support_tickets_user_id_fkey(full_name, email)"
        )
        .order("last_message_at", { ascending: false })
        .limit(100);
      return NextResponse.json({ tickets: data || [] });
    } catch {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ tickets: [] });

  // Aislamiento estricto: un invitado solo ve los tickets de su propia sesión anónima UUID
  const { data } = await supabase
    .from("support_tickets")
    .select(
      "id, ticket_number, reason, status, otp_verified_at, last_message_at, unread_user"
    )
    .eq("user_id", user.id)
    .order("last_message_at", { ascending: false });

  return NextResponse.json({ tickets: data || [] });
}

const CreateTicketSchema = z.object({
  reason: z.string().min(2).max(80),
  message: z.string().min(2).max(2000),
  guestEmail: z.string().email().nullable().optional(),
  guestWhatsapp: z.string().max(20).nullable().optional(),
  turnstileToken: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    return await createTicket(req);
  } catch (err) {
    console.error("[support/tickets POST]", err);
    return NextResponse.json(
      { error: "No se pudo abrir el ticket en este momento. Intenta de nuevo." },
      { status: 500 }
    );
  }
}

async function createTicket(req: NextRequest) {
  const ip = getClientIp(req);
  let body: z.infer<typeof CreateTicketSchema>;
  try {
    body = CreateTicketSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Completa los campos requeridos del ticket." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  let {
    data: { user },
  } = await supabase.auth.getUser();

  // Ticket sin sesión iniciada (ej. "Olvido clave"): exige Cloudflare Turnstile + Rate Limit 3/hora
  if (!user) {
    const rl = await checkRateLimit("register_guest", `support:${ip}`);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Has superado el límite de tickets sin sesión por hora." },
        { status: 429 }
      );
    }
    const okTurnstile = await verifyTurnstileToken(body.turnstileToken, ip);
    if (!okTurnstile) {
      return NextResponse.json(
        { error: "Verificación anti-bot no superada." },
        { status: 403 }
      );
    }

    const { data: anonAuth, error: anonErr } = await supabase.auth.signInAnonymously({
      options: { data: { full_name: "Invitado Soporte" } },
    });
    if (anonErr || !anonAuth.user) {
      return NextResponse.json(
        { error: "No se pudo inicializar el canal seguro de soporte." },
        { status: 500 }
      );
    }
    user = anonAuth.user;
  }

  const { data, error } = await supabase.rpc("create_support_ticket", {
    p_reason: sanitizePlainText(body.reason, 80),
    p_message: sanitizePlainText(body.message, 2000),
    p_guest_email: body.guestEmail ?? undefined,
    p_guest_whatsapp: body.guestWhatsapp ?? undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error, "No se pudo abrir el ticket.");
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { ticket_id: string; ticket_number: number };
  const settings = await getNotificationSettings();
  const tpl = settings.events_config.support_new_ticket || DEFAULT_EVENTS_CONFIG.support_new_ticket;
  const cleanReason = sanitizePlainText(body.reason, 60);

  await Promise.allSettled([
    broadcastRealtimeEvent("admin:support", "message", {
      ticket_id: resObj.ticket_id,
      ticket_number: resObj.ticket_number,
    }),
    sendPushToAdmins(
      "support",
      {
        title: interpolatePushTemplate(tpl.title, {
          ticket: resObj.ticket_number,
          motivo: cleanReason,
        }),
        body: interpolatePushTemplate(tpl.body, {
          ticket: resObj.ticket_number,
          motivo: cleanReason,
        }),
        url: `/admin/soporte?ticket=${resObj.ticket_id}`,
        tag: `admin-support-ticket-${resObj.ticket_id}`,
      },
      "support_new_ticket"
    ),
  ]);

  return NextResponse.json(resObj);
}
