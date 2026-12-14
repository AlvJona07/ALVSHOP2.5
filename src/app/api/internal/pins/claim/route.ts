import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";
import { logBotEvent, verifyWorkerHmac } from "@/lib/bot/live-logs";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const okSig = verifyWorkerHmac(
    rawBody,
    req.headers.get("x-worker-timestamp"),
    req.headers.get("x-worker-signature")
  );
  if (!okSig) {
    return NextResponse.json({ error: "Firma HMAC inválida." }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  const { data: settings } = await admin
    .from("pin_bot_settings" as never)
    .select("auto_redeem_enabled")
    .eq("id", 1)
    .maybeSingle();

  const autoEnabled =
    (settings as { auto_redeem_enabled?: boolean } | null)?.auto_redeem_enabled !== false;
  if (!autoEnabled) {
    return NextResponse.json({ ok: true, paused: true, pins: [] });
  }

  let limit = 5;
  try {
    const parsed = JSON.parse(rawBody || "{}") as { limit?: number };
    if (parsed.limit && Number.isFinite(parsed.limit)) {
      limit = Math.min(10, Math.max(1, Number(parsed.limit)));
    }
  } catch {
    // default limit
  }

  const { data, error } = await admin.rpc("svc_claim_pending_pins" as never, {
    p_limit: limit,
  } as never);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const claimed = (data || []) as unknown as Array<{
    id: string;
    order_id: string | null;
    order_code: string | null;
    player_id: string;
    pin_cipher: string;
    attempts: number;
  }>;

  const pins: Array<{
    id: string;
    order_code: string | null;
    player_id: string;
    pin: string;
    attempts: number;
  }> = [];

  for (const row of claimed) {
    try {
      const plain = decryptSecret(row.pin_cipher);
      pins.push({
        id: row.id,
        order_code: row.order_code,
        player_id: row.player_id,
        pin: plain,
        attempts: row.attempts,
      });

      await logBotEvent({
        source: "pin_bot",
        level: "info",
        orderId: row.order_id,
        orderCode: row.order_code,
        pinId: row.id,
        playerId: row.player_id,
        title: `Bot iniciando canje (Intento #${row.attempts})`,
        message: `El bot tomó el PIN del pedido ${row.order_code || ""} para canjearlo en redeempins.com en el ID ${row.player_id}.`,
      });
    } catch (err) {
      await logBotEvent({
        source: "pin_bot",
        level: "error",
        orderId: row.order_id,
        orderCode: row.order_code,
        pinId: row.id,
        playerId: row.player_id,
        title: "No se pudo descifrar el PIN",
        message: "Verifica que API_ENCRYPTION_SECRET sea la misma llave con la que se guardó el PIN.",
        rawDetail: err instanceof Error ? err.message : "decrypt_error",
      });
    }
  }

  return NextResponse.json({ ok: true, paused: false, pins });
}
