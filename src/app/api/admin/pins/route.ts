import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { logBotEvent } from "@/lib/bot/live-logs";
import { sendPushForOrderItem } from "@/lib/push/webpush";

export async function GET(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const statusFilter = req.nextUrl.searchParams.get("status") || "";
  const sourceFilter = req.nextUrl.searchParams.get("source") || "";
  const admin = getSupabaseAdminClient();

  const logsQuery = admin
    .from("bot_live_logs" as never)
    .select("*")
    .order("created_at", { ascending: false })
    .limit(80);

  const [pinsRes, logsRes, settingsRes] = await Promise.all([
    supabase.rpc("admin_list_internal_pins" as never, {
      p_status: statusFilter || null,
    } as never),
    sourceFilter && sourceFilter !== "all"
      ? logsQuery.eq("source", sourceFilter)
      : logsQuery,
    admin
      .from("pin_bot_settings" as never)
      .select("auto_redeem_enabled, worker_url, updated_at")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const pins = (pinsRes.data || []) as unknown as Array<{
    id: string;
    order_id: string | null;
    order_code: string | null;
    provider: string;
    external_product_id: string | null;
    player_id: string;
    provider_order_ref: string | null;
    redemption_status: string;
    redeemed_note: string | null;
    last_error: string | null;
    attempts: number;
    redeemed_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const stats = {
    total: pins.length,
    pending: pins.filter((p) => p.redemption_status === "pending").length,
    redeeming: pins.filter((p) => p.redemption_status === "redeeming").length,
    redeemed: pins.filter((p) => p.redemption_status === "redeemed").length,
    failed: pins.filter(
      (p) => p.redemption_status === "failed" || p.redemption_status === "manual_required"
    ).length,
  };

  return NextResponse.json({
    pins,
    logs: logsRes.data || [],
    settings: (settingsRes.data as { auto_redeem_enabled: boolean; worker_url: string | null } | null) || {
      auto_redeem_enabled: true,
      worker_url: null,
    },
    stats,
  });
}

const ToggleBotSchema = z.object({
  action: z.literal("toggle_bot"),
  auto_redeem_enabled: z.boolean(),
  worker_url: z.string().max(300).nullable().optional(),
});

const UpdatePinSchema = z.object({
  action: z.literal("update_pin"),
  pinId: z.string().uuid(),
  status: z.enum(["pending", "redeeming", "redeemed", "failed", "manual_required"]),
  playerId: z.string().max(60).optional(),
  note: z.string().max(400).optional(),
  completeOrder: z.boolean().optional(),
});

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  redeeming: "Canjeando",
  redeemed: "Canjeado",
  failed: "Fallido",
  manual_required: "Revisión Manual",
};

export async function PATCH(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const raw = await req.json().catch(() => ({}));
  const admin = getSupabaseAdminClient();

  if (raw?.action === "toggle_bot") {
    let parsed: z.infer<typeof ToggleBotSchema>;
    try {
      parsed = ToggleBotSchema.parse(raw);
    } catch {
      return NextResponse.json({ error: "Configuración inválida." }, { status: 400 });
    }

    const { error } = await admin.from("pin_bot_settings" as never).upsert({
      id: 1,
      auto_redeem_enabled: parsed.auto_redeem_enabled,
      worker_url: parsed.worker_url?.trim() || null,
      updated_at: new Date().toISOString(),
    } as never);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logBotEvent({
      source: "pin_bot",
      level: "info",
      title: parsed.auto_redeem_enabled
        ? "Bot Canjeador de PINes ACTIVADO"
        : "Bot Canjeador de PINes PAUSADO",
      message: parsed.auto_redeem_enabled
        ? "El bot automático retomará el canje de los PINes pendientes en redeempins.com."
        : "El canje automático fue pausado por administración. Los PINes quedarán en espera en la bóveda.",
    });

    return NextResponse.json({ ok: true });
  }

  if (raw?.action === "update_pin") {
    let parsed: z.infer<typeof UpdatePinSchema>;
    try {
      parsed = UpdatePinSchema.parse(raw);
    } catch {
      return NextResponse.json({ error: "Datos del PIN inválidos." }, { status: 400 });
    }

    const cleanNote = parsed.note ? sanitizePlainText(parsed.note, 400) : null;
    const cleanPlayer = parsed.playerId ? sanitizePlainText(parsed.playerId, 60) : null;

    const { data, error } = await supabase.rpc("admin_update_pin_status" as never, {
      p_pin_id: parsed.pinId,
      p_status: parsed.status,
      p_player_id: cleanPlayer,
      p_note: cleanNote,
      p_complete_order: Boolean(parsed.completeOrder),
    } as never);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "No se pudo actualizar el estado del PIN." },
        { status: 400 }
      );
    }

    const resObj = data as {
      pin_id: string;
      order_id: string | null;
      order_code: string | null;
      status: string;
      player_id: string;
      user_id: string | null;
    };

    const label = STATUS_LABELS[parsed.status] || parsed.status;
    await logBotEvent({
      source: "pin_bot",
      level:
        parsed.status === "redeemed"
          ? "success"
          : parsed.status === "failed"
          ? "error"
          : parsed.status === "manual_required"
          ? "warning"
          : "info",
      orderId: resObj.order_id,
      orderCode: resObj.order_code,
      pinId: resObj.pin_id,
      playerId: resObj.player_id,
      title: `Estado actualizado manualmente a "${label}"`,
      message: cleanNote
        ? `Un administrador marcó el PIN de ${resObj.order_code || "la orden"} (ID ${resObj.player_id}) como ${label}. Nota: ${cleanNote}`
        : `Un administrador cambió el estado del PIN de ${resObj.order_code || "la orden"} (ID ${resObj.player_id}) a ${label}.`,
    });

    // Si se completó el pedido del cliente al marcarlo como Canjeado, envía Push al cliente
    if (parsed.completeOrder && parsed.status === "redeemed" && resObj.user_id && resObj.order_id) {
      const { data: ord } = await admin
        .from("orders")
        .select("item_id, net_paid_amount")
        .eq("id", resObj.order_id)
        .maybeSingle();

      await sendPushForOrderItem({
        userId: resObj.user_id,
        itemId: ord?.item_id,
        orderId: resObj.order_id,
        orderCode: resObj.order_code,
        phase: "completed",
        amountUsd: ord?.net_paid_amount ? Number(ord.net_paid_amount) : null,
        url: "/perfil?tab=billetera",
      });
    }

    return NextResponse.json({ ok: true, result: resObj });
  }

  return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
}

export async function POST(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string; pinId?: string };
  if (body.action !== "reveal_pin" || !body.pinId) {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("admin_reveal_internal_pin" as never, {
    p_pin_id: body.pinId,
  } as never);

  if (error || !data) {
    return NextResponse.json({ error: "No se pudo consultar el PIN." }, { status: 404 });
  }

  const row = data as {
    pin_id: string;
    order_code: string | null;
    player_id: string;
    pin_cipher: string;
  };

  try {
    const plainPin = decryptSecret(row.pin_cipher);
    return NextResponse.json({
      ok: true,
      orderCode: row.order_code,
      playerId: row.player_id,
      pin: plainPin,
    });
  } catch {
    return NextResponse.json({ error: "No se pudo descifrar el PIN." }, { status: 500 });
  }
}
