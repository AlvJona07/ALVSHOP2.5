import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";

const PushSubSchema = z.object({
  endpoint: z.string().url().startsWith("https://"),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(6),
  }),
});

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext();
  // Permite tanto usuarios registrados como invitados con sesión anónima (ej. ticket de soporte)
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión o abre un ticket primero." }, { status: 401 });
  }

  let body: z.infer<typeof PushSubSchema>;
  try {
    body = PushSubSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Suscripción Web Push inválida." }, { status: 400 });
  }

  await supabase.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: user.id,
    endpoint: body.endpoint,
    p256dh: body.keys.p256dh,
    auth: body.keys.auth,
    user_agent: req.headers.get("user-agent")?.slice(0, 250) || null,
  });

  if (error) {
    return NextResponse.json({ error: "No se pudo registrar la suscripción." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (endpoint) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("endpoint", endpoint);
  }
  return NextResponse.json({ ok: true });
}
