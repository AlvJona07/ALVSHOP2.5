import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { checkRateLimit } from "@/lib/redis/store";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToUser } from "@/lib/push/webpush";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  await supabase.rpc("mark_ticket_read", { p_ticket_id: id });

  // RLS valida que user_id === auth.uid() o has_admin_permission('support')
  const { data, error } = await supabase
    .from("support_messages")
    .select("id, sender_kind, body, created_at")
    .eq("ticket_id", id)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }

  return NextResponse.json({ messages: data || [] });
}

const MsgSchema = z.object({ body: z.string().min(1).max(2000) });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const rl = await checkRateLimit("support_msg", user.id);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Estás enviando mensajes demasiado rápido. Espera unos segundos." },
      { status: 429 }
    );
  }

  let parsed: z.infer<typeof MsgSchema>;
  try {
    parsed = MsgSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Mensaje inválido." }, { status: 400 });
  }

  const clean = sanitizePlainText(parsed.body, 2000);
  if (!clean) {
    return NextResponse.json({ error: "El mensaje está vacío." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("send_support_message", {
    p_ticket_id: id,
    p_body: clean,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { sender_kind: string; ticket_user_id: string };
  if (resObj.sender_kind === "admin") {
    void sendPushToUser(resObj.ticket_user_id, {
      title: "Respuesta de Soporte ALV SHOP",
      body: clean.slice(0, 100),
      url: `/soporte?ticket=${id}`,
    });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { closed } = (await req.json().catch(() => ({ closed: true }))) as {
    closed?: boolean;
  };

  const { error } = await supabase.rpc("admin_close_ticket", {
    p_ticket_id: id,
    p_closed: Boolean(closed),
  });

  if (error) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
  return NextResponse.json({ ok: true });
}
