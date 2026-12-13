import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { setUserKillSwitch } from "@/lib/redis/store";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: ticketId } = await params;
  let adminId: string;
  try {
    const ctx = await requireAdminContext("support");
    adminId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let newPassword: string;
  try {
    const parsed = z
      .object({ newPassword: z.string().min(8).max(128) })
      .parse(await req.json());
    newPassword = parsed.newPassword;
  } catch {
    return NextResponse.json(
      { error: "La contraseña debe tener al menos 8 caracteres." },
      { status: 400 }
    );
  }

  const admin = getSupabaseAdminClient();

  // Gate obligatorio en PostgreSQL: falla con OTP_NOT_VERIFIED si no hay OTP verificado vigente
  const { data: targetUserId, error: consumeErr } = await admin.rpc(
    "svc_consume_password_reset",
    {
      p_ticket_id: ticketId,
      p_admin_id: adminId,
    }
  );

  if (consumeErr || !targetUserId) {
    const mapped = mapSafeBusinessError(consumeErr);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const { error: authErr } = await admin.auth.admin.updateUserById(targetUserId, {
    password: newPassword,
  });

  if (authErr) {
    return NextResponse.json(
      { error: "No se pudo actualizar la credencial en el motor de autenticación." },
      { status: 500 }
    );
  }

  // Revoca sesiones previas comprometidas y asegura estado activo en Kill-Switch
  await admin.auth.admin.signOut(targetUserId).catch(() => {});
  await setUserKillSwitch(targetUserId, "active");

  return NextResponse.json({ ok: true });
}
