import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/redis/store";
import { getClientIp } from "@/lib/security/csrf";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { sanitizePlainText } from "@/lib/security/sanitize";

const RegisterSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(180),
  whatsappCountryCode: z.string().regex(/^\+[0-9]{1,4}$/),
  whatsappNumber: z.string().regex(/^[0-9]{6,15}$/),
  password: z.string().min(8).max(128),
  country: z.string().length(2).nullable().optional(),
  nickname: z
    .string()
    .regex(/^[A-Za-z0-9_.]{3,24}$/)
    .nullable()
    .optional(),
  age: z.number().int().min(10).max(120).nullable().optional(),
  turnstileToken: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit("register_guest", ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos de registro desde esta red. Intenta más tarde." },
      { status: 429 }
    );
  }

  let body: z.infer<typeof RegisterSchema>;
  try {
    body = RegisterSchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "Revisa que todos los campos obligatorios tengan formato válido." },
      { status: 400 }
    );
  }

  const turnstileOk = await verifyTurnstileToken(body.turnstileToken, ip);
  if (!turnstileOk) {
    return NextResponse.json(
      { error: "Verificación de seguridad anti-bot no superada." },
      { status: 403 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = getSupabaseAdminClient();

  if (body.nickname) {
    const { data: available } = await admin.rpc("is_nickname_available", {
      p_nickname: body.nickname,
    });
    if (!available) {
      return NextResponse.json(
        { error: "Ese Nickname ya está en uso. Por favor elige otro." },
        { status: 409 }
      );
    }
  }

  // Se crea la cuenta con el cliente admin y email_confirm=true: NO se envía correo de
  // confirmación (evita rebotes/límites del SMTP gratuito de Supabase y suspensiones).
  const { data, error } = await admin.auth.admin.createUser({
    email: body.email.trim().toLowerCase(),
    password: body.password,
    email_confirm: true,
    user_metadata: {
      full_name: sanitizePlainText(body.fullName, 120),
      whatsapp_country_code: body.whatsappCountryCode,
      whatsapp_number: body.whatsappNumber,
      country: body.country ? body.country.toUpperCase() : null,
      nickname: body.nickname || null,
      age: body.age ?? null,
    },
  });
  if (error) console.error("[register] createUser:", error.message);

  if (error || !data.user) {
    return NextResponse.json(
      { error: "No fue posible crear la cuenta con los datos proporcionados." },
      { status: 400 }
    );
  }

  // Si aún no existe ningún Admin Principal en la base de datos, promueve la primera cuenta propietaria
  try {
    await admin.rpc("svc_bootstrap_main_admin", {
      p_email: body.email.trim().toLowerCase(),
    });
  } catch {
    // Ya existe un Admin Principal; el usuario queda como cliente estándar.
  }

  return NextResponse.json({ ok: true });
}
