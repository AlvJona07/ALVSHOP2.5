import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushForOrderItem } from "@/lib/push/webpush";
import { dispatchOrderToSupplier } from "@/lib/integrations/dispatch";
import { syncProcessingSupplierOrders } from "@/lib/integrations/sync-orders";
import { broadcastRealtimeEvent } from "@/lib/supabase/realtime-broadcast";
import { cacheInvalidate } from "@/lib/redis/store";

export async function GET(req: NextRequest) {
  try {
    await requireAdminContext("orders");
    const status = req.nextUrl.searchParams.get("status") || "new";
    if (status === "processing" || status === "completed") {
      await syncProcessingSupplierOrders({ maxOrders: 15 }).catch(() => {});
    }
    const admin = getSupabaseAdminClient();
    const { data } = await admin
      .from("orders")
      .select(
        "*, profiles!orders_user_id_fkey(full_name, email, whatsapp_country_code, whatsapp_number)"
      )
      .eq("status", status as "new" | "processing" | "completed" | "rejected")
      .order("created_at", { ascending: false })
      .limit(100);

    return NextResponse.json({ orders: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

const UpdateOrderSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["processing", "completed", "rejected"]),
  reason: z.string().max(500).optional(),
  deliveryMessage: z.string().max(2000).optional(),
});

export async function PATCH(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof UpdateOrderSchema>;
  try {
    body = UpdateOrderSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: body.orderId,
    p_status: body.status,
    p_reason: body.reason ? sanitizePlainText(body.reason, 500) : undefined,
    p_delivery_message: body.deliveryMessage
      ? sanitizePlainText(body.deliveryMessage, 2000)
      : undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { order_id: string; user_id: string; status: string };
  if (resObj.status === "processing") {
    const dispatch = await dispatchOrderToSupplier(resObj.order_id);
    if (dispatch.completed) resObj.status = "completed";
  }
  await cacheInvalidate("alv:catalog:base:v1");

  // Matriz 3.2 Notificaciones Push al Cliente dueño del pedido (usa la notificación vinculada del producto/subproducto)
  const adminClient = getSupabaseAdminClient();
  const { data: orderMeta } = await adminClient
    .from("orders")
    .select("item_id, item_name, order_code, net_paid_amount" as never)
    .eq("id", resObj.order_id)
    .maybeSingle();

  const meta = orderMeta as {
    item_id?: string | null;
    item_name?: string | null;
    order_code?: string | null;
    net_paid_amount?: number | null;
  } | null;

  if (
    resObj.status === "processing" ||
    resObj.status === "completed" ||
    resObj.status === "rejected"
  ) {
    await Promise.allSettled([
      broadcastRealtimeEvent(`orders:user:${resObj.user_id}`, "order_changed", {
        order_id: resObj.order_id,
        status: resObj.status,
      }),
      sendPushForOrderItem({
        userId: resObj.user_id,
        itemId: meta?.item_id,
        itemName: meta?.item_name,
        orderId: resObj.order_id,
        orderCode: meta?.order_code,
        phase:
          resObj.status === "completed"
            ? "completed"
            : resObj.status === "rejected"
            ? "rejected"
            : "paid",
        amountUsd: meta?.net_paid_amount ?? null,
        url: "/perfil?tab=billetera",
      }),
    ]);
  }

  return NextResponse.json(resObj);
}
