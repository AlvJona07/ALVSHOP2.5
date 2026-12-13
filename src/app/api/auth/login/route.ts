import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, isUserBlockedByKillSwitch } from "@/lib/redis/store";
import { getClientIp } from "@/lib/security/csrf";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

const LoginSchema = z.object({
  identifier: z.string().min(2).max(180),
  password: z.string().min(1).max(128),
  turnstileToken: z.string().optional(),
});

// Respuesta uniforme para impedir enumeración de usuarios (Sección 6.4.4)
const UNIFORM_ERROR = "Credenciales inválidas.";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  let body: z.infer<typeof LoginSchema>;
  try {
    body = LoginSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: UNIFORM_ERROR }, { status: 400 });
  }

  const rlIp = await checkRateLimit("login", `ip:${ip}`);
  const rlId = await checkRateLimit("login", `id:${body.identifier.toLowerCase()}`);
  if (!rlIp.allowed || !rlId.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos fallidos. Espera 10 minutos antes de reintentar." },
      { status: 429 }
    );
  }

  const turnstileOk = await verifyTurnstileToken(body.turnstileToken, ip);
  if (!turnstileOk) {
    return NextResponse.json(
      { error: "Verificación de seguridad anti-bot no superada." },
      { status: 403 }
    );
  }

  const admin = getSupabaseAdminClient();
  const { data: resolvedEmail } = await admin.rpc("resolve_login_identifier", {
    p_identifier: body.identifier.trim(),
  });

  if (!resolvedEmail) {
    return NextResponse.json({ error: UNIFORM_ERROR }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password: body.password,
  });

  if (error || !data.user) {
    return NextResponse.json({ error: UNIFORM_ERROR }, { status: 401 });
  }

  if (await isUserBlockedByKillSwitch(data.user.id)) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: "Tu cuenta se encuentra suspendida." }, { status: 403 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_suspended")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.is_suspended) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: "Tu cuenta se encuentra suspendida." }, { status: 403 });
  }

  const redirectTo =
    profile?.role === "admin_principal" || profile?.role === "admin_secundario"
      ? "/admin"
      : "/";

  return NextResponse.json({ ok: true, redirectTo });
}
