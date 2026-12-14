import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { logBotEvent, translateBotError, verifyWorkerHmac } from "@/lib/bot/live-logs";
import { sendPushForOrderItem, sendPushToAdmins } from "@/lib/push/webpush";

const ReportSchema = z.object({
  pinId: z.string().uuid(),
  status: z.enum(["redeemed", "failed", "manual_required"]),
  rawMessage: z.string().max(1000).optional(),
});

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

  let body: z.infer<typeof ReportSchema>;
  try {
    body = ReportSchema.parse(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: "Payload de reporte inválido." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const translated =
    body.status === "redeemed"
      ? {
          title: "PIN canjeado automáticamente con éxito",
          message: `El PIN se canjeó correctamente en redeempins.com. El pedido del cliente fue marcado como Completado.`,
          level: "success" as const,
          finalStatus: "redeemed" as const,
        }
      : (() => {
          const t = translateBotError(body.rawMessage);
          return {
            title: t.title,
            message: t.message,
            level: t.level,
            finalStatus:
              body.status === "manual_required" ? ("manual_required" as const) : t.suggestedStatus,
          };
        })();

  const { data, error } = await admin.rpc("svc_report_pin_result" as never, {
    p_pin_id: body.pinId,
    p_status: translated.finalStatus,
    p_note: translated.message,
    p_complete_order: translated.finalStatus === "redeemed",
  } as never);

  if (error || !data) {
    return NextResponse.json({ error: error?.message || "PIN no encontrado." }, { status: 404 });
  }

  const resObj = data as {
    pin_id: string;
    order_id: string | null;
    order_code: string | null;
    player_id: string;
    status: string;
    user_id: string | null;
    item_id: string | null;
    net_paid_amount: number | null;
  };

  await logBotEvent({
    source: "pin_bot",
    level: translated.level,
    orderId: resObj.order_id,
    orderCode: resObj.order_code,
    pinId: resObj.pin_id,
    playerId: resObj.player_id,
    title: translated.title,
    message: `${resObj.order_code ? `[${resObj.order_code}] ` : ""}${translated.message}`,
    rawDetail: body.rawMessage || null,
  });

  if (translated.finalStatus === "redeemed" && resObj.user_id && resObj.order_id) {
    await sendPushForOrderItem({
      userId: resObj.user_id,
      itemId: resObj.item_id,
      orderId: resObj.order_id,
      orderCode: resObj.order_code,
      phase: "completed",
      amountUsd: resObj.net_paid_amount ? Number(resObj.net_paid_amount) : null,
      url: "/perfil?tab=billetera",
    });
  } else {
    await sendPushToAdmins(
      "orders",
      {
        title: `${translated.title} · ${resObj.order_code || ""}`,
        body: translated.message.slice(0, 140),
        url: "/admin/pines",
        tag: `pin-alert-${resObj.pin_id}`,
      },
      "order_created"
    );
  }

  return NextResponse.json({ ok: true, result: resObj });
}
