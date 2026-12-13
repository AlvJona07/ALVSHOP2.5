import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/redis/store";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import {
  DEFAULT_EVENTS_CONFIG,
  getNotificationSettings,
  interpolatePushTemplate,
  sendPushToAdmins,
  sendPushToUser,
} from "@/lib/push/webpush";
import { broadcastRealtimeEvent } from "@/lib/supabase/realtime-broadcast";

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

  const resObj = data as {
    message_id: string;
    sender_kind: "user" | "guest" | "admin" | "system";
    ticket_user_id: string;
  };

  // Obtener número de ticket para notificaciones claras
  let ticketNumber: number | string = "";
  try {
    const admin = getSupabaseAdminClient();
    const { data: tk } = await admin
      .from("support_tickets")
      .select("ticket_number")
      .eq("id", id)
      .maybeSingle();
    if (tk?.ticket_number) ticketNumber = tk.ticket_number;
  } catch {
    // ignore
  }

  const settings = await getNotificationSettings();

  // Broadcast en tiempo real + Web Push garantizado (await) para que Vercel no lo corte antes de enviarlo
  const tasks: Promise<unknown>[] = [
    broadcastRealtimeEvent(`support:ticket:${id}`, "message", {
      ticket_id: id,
      message_id: resObj.message_id,
      sender_kind: resObj.sender_kind,
    }),
    broadcastRealtimeEvent("admin:support", "message", {
      ticket_id: id,
      message_id: resObj.message_id,
      sender_kind: resObj.sender_kind,
    }),
  ];

  if (resObj.sender_kind === "admin") {
    const tpl = settings.events_config.support_reply_user || DEFAULT_EVENTS_CONFIG.support_reply_user;
    tasks.push(
      sendPushToUser(
        resObj.ticket_user_id,
        {
          title: interpolatePushTemplate(tpl.title, {
            ticket: ticketNumber,
            mensaje: clean.slice(0, 120),
          }),
          body: interpolatePushTemplate(tpl.body, {
            ticket: ticketNumber,
            mensaje: clean.slice(0, 140),
          }),
          url: `/soporte?ticket=${id}`,
          tag: `support-ticket-${id}`,
        },
        "support_reply_user"
      )
    );
  } else {
    const tpl = settings.events_config.support_reply_admin || DEFAULT_EVENTS_CONFIG.support_reply_admin;
    tasks.push(
      sendPushToAdmins(
        "support",
        {
          title: interpolatePushTemplate(tpl.title, {
            ticket: ticketNumber,
            mensaje: clean.slice(0, 120),
          }),
          body: interpolatePushTemplate(tpl.body, {
            ticket: ticketNumber,
            mensaje: clean.slice(0, 140),
          }),
          url: `/admin/soporte?ticket=${id}`,
          tag: `admin-support-ticket-${id}`,
        },
        "support_reply_admin"
      )
    );
  }

  await Promise.allSettled(tasks);

  return NextResponse.json({
    ok: true,
    message: {
      id: resObj.message_id,
      sender_kind: resObj.sender_kind,
      body: clean,
      created_at: new Date().toISOString(),
    },
  });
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

  await Promise.allSettled([
    broadcastRealtimeEvent(`support:ticket:${id}`, "message", { ticket_id: id }),
    broadcastRealtimeEvent("admin:support", "message", { ticket_id: id }),
  ]);

  return NextResponse.json({ ok: true });
}
