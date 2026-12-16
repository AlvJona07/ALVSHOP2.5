import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { acquireDistributedLock } from "@/lib/redis/store";
import { getRelsOrderStatus } from "@/lib/integrations/relsstore";
import { getRaOrderStatus } from "@/lib/integrations/recargasamerica";
import { getHexzOrder, getHexzOrderCodes } from "@/lib/integrations/hexz";
import { sendPushForOrderItem, sendPushToAdmins } from "@/lib/push/webpush";
import { logBotEvent } from "@/lib/bot/live-logs";

const DONE_STATES = new Set([
  "entregado",
  "completado",
  "completed",
  "delivered",
  "success",
  "done",
]);

const FAILED_STATES = new Set([
  "fallido",
  "failed",
  "rechazado",
  "rejected",
  "cancelado",
  "cancelled",
  "canceled",
  "devuelto",
  "refunded",
]);

function parseSupplierRef(notes?: string | null): {
  provider: "rels" | "ra" | "hexz" | "hexz_likes";
  ref: string;
} | null {
  if (!notes) return null;
  const match = notes.match(/\[SUPPLIER_REF:(rels|ra|hexz_likes|hexz):([^\]]+)\]/);
  if (!match) return null;
  return {
    provider: match[1] as "rels" | "ra" | "hexz" | "hexz_likes",
    ref: match[2].trim(),
  };
}

/**
 * Sincroniza automáticamente órdenes en estado "processing" consultando el estado real
 * en el proveedor (Rels Store, RecargasAmérica, Hexz).
 * Cuando el proveedor confirma entrega, cambia automáticamente el pedido a "completed",
 * limpia el mensaje al cliente (sin mostrar nombres de proveedores) y envía Push.
 */
export async function syncProcessingSupplierOrders(options?: {
  userId?: string;
  maxOrders?: number;
}): Promise<{ checked: number; completed: number }> {
  const scopeKey = `sync:supplier_orders:${options?.userId || "all"}`;
  // Throttling de 6 segundos para no saturar APIs externas en recargas seguidas
  const gotLock = await acquireDistributedLock(scopeKey, 6);
  if (!gotLock) return { checked: 0, completed: 0 };

  const admin = getSupabaseAdminClient();
  let query = admin
    .from("orders")
    .select("*")
    .eq("status", "processing")
    .ilike("admin_notes", "%[SUPPLIER_REF:%")
    .order("created_at", { ascending: false })
    .limit(options?.maxOrders || 12);

  if (options?.userId) {
    query = query.eq("user_id", options.userId);
  }

  interface SyncOrderRow {
    id: string;
    user_id: string;
    item_id: string | null;
    order_code?: string | null;
    item_snapshot: unknown;
    net_paid_amount: number | string;
    admin_notes: string | null;
    status: string;
  }

  const { data: rows } = await query;
  const orders = (rows || []) as unknown as SyncOrderRow[];

  if (orders.length === 0) return { checked: 0, completed: 0 };

  let completedCount = 0;

  await Promise.allSettled(
    orders.map(async (order) => {
      const parsed = parseSupplierRef(order.admin_notes);
      if (!parsed) return;

      // No auto-completar órdenes que tienen PIN pendiente en bóveda interna
      if (order.admin_notes?.includes("bóveda interna")) return;

      const orderLabel = order.order_code || `#${order.id.slice(0, 8)}`;
      const snap = (order.item_snapshot || {}) as { name?: string };

      try {
        if (parsed.provider === "rels") {
          const res = await getRelsOrderStatus(parsed.ref);
          const ped = res?.pedido;
          if (!ped) return;
          const st = String(ped.estado || "").toLowerCase();

          if (DONE_STATES.has(st)) {
            await admin
              .from("orders")
              .update({
                status: "completed",
                completed_at: ped.entregado || new Date().toISOString(),
                delivery_message:
                  "¡Entrega completada! Tus artículos ya fueron enviados a tu cuenta.",
                admin_notes: `${order.admin_notes || ""} · Sincronizado: entregado`.slice(0, 1500),
              })
              .eq("id", order.id)
              .eq("status", "processing");

            completedCount += 1;
            await Promise.allSettled([
              sendPushForOrderItem({
                userId: order.user_id,
                itemId: order.item_id,
                itemName: snap.name,
                orderId: order.id,
                orderCode: order.order_code,
                phase: "completed",
                amountUsd: Number(order.net_paid_amount),
                url: "/perfil?tab=billetera",
              }),
              logBotEvent({
                source: "supplier_dispatch",
                level: "success",
                orderId: order.id,
                orderCode: orderLabel,
                title: `Pedido completado automáticamente (${orderLabel})`,
                message: `El pedido ${orderLabel} (${snap.name || "regalo"}) ya fue entregado en la cuenta del jugador y se marcó como Finalizado.`,
              }),
            ]);
          } else if (FAILED_STATES.has(st) || ped.correoLleno) {
            const reason = ped.correoLleno
              ? "El correo interno del juego del jugador está lleno. Pídele que vacíe su buzón en Free Fire."
              : ped.motivo || `El proveedor reportó estado "${ped.estado}".`;

            if (!order.admin_notes?.includes("[SYNC_ALERT]")) {
              await admin
                .from("orders")
                .update({
                  delivery_message: ped.correoLleno
                    ? "Tu buzón del juego está lleno. Vacíalo y contacta con soporte para reenviar tu entrega."
                    : "Estamos revisando tu pedido con soporte. Te notificaremos en breve.",
                  admin_notes: `${order.admin_notes || ""} [SYNC_ALERT] ${reason}`.slice(0, 1500),
                })
                .eq("id", order.id);

              await Promise.allSettled([
                logBotEvent({
                  source: "supplier_dispatch",
                  level: "warning",
                  orderId: order.id,
                  orderCode: orderLabel,
                  title: `Atención en pedido ${orderLabel}`,
                  message: reason,
                }),
                sendPushToAdmins(
                  "orders",
                  {
                    title: `Revisión requerida · ${orderLabel}`,
                    body: reason.slice(0, 130),
                    url: "/admin/pedidos",
                    tag: `sync-alert-${order.id}`,
                  },
                  "order_created"
                ),
              ]);
            }
          }
          return;
        }

        if (parsed.provider === "ra") {
          const res = await getRaOrderStatus(parsed.ref);
          const st = String(res?.status || "").toLowerCase();
          if (DONE_STATES.has(st)) {
            await admin
              .from("orders")
              .update({
                status: "completed",
                completed_at: new Date().toISOString(),
                delivery_message:
                  "¡Entrega completada! Tu recarga ya fue acreditada en tu cuenta.",
                admin_notes: `${order.admin_notes || ""} · Sincronizado: completed`.slice(0, 1500),
              })
              .eq("id", order.id)
              .eq("status", "processing");

            completedCount += 1;
            await sendPushForOrderItem({
              userId: order.user_id,
              itemId: order.item_id,
              itemName: snap.name,
              orderId: order.id,
              orderCode: order.order_code,
              phase: "completed",
              amountUsd: Number(order.net_paid_amount),
              url: "/perfil?tab=billetera",
            });
          }
          return;
        }

        if (parsed.provider === "hexz") {
          const res = await getHexzOrder(parsed.ref);
          const st = String(res?.order?.status || "").toLowerCase();
          if (DONE_STATES.has(st)) {
            let msg = "¡Entrega completada! Tu recarga ya fue acreditada en tu cuenta.";
            try {
              const codesRes = await getHexzOrderCodes(String(res.order.id || parsed.ref));
              const codes = codesRes.order.items.flatMap((i) => i.codes || []);
              if (codes.length > 0) {
                msg = `¡Entrega completada! Códigos: ${codes.join(" · ")}`;
              }
            } catch {
              // no codes
            }
            await admin
              .from("orders")
              .update({
                status: "completed",
                completed_at: new Date().toISOString(),
                delivery_message: msg,
                admin_notes: `${order.admin_notes || ""} · Sincronizado: completed`.slice(0, 1500),
              })
              .eq("id", order.id)
              .eq("status", "processing");

            completedCount += 1;
            await sendPushForOrderItem({
              userId: order.user_id,
              itemId: order.item_id,
              itemName: snap.name,
              orderId: order.id,
              orderCode: order.order_code,
              phase: "completed",
              amountUsd: Number(order.net_paid_amount),
              url: "/perfil?tab=billetera",
            });
          }
        }
      } catch {
        // Error transitorio consultando proveedor: se reintentará en el siguiente refresco
      }
    })
  );

  return { checked: orders.length, completed: completedCount };
}
