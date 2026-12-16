import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { acquireDistributedLock, releaseDistributedLock } from "@/lib/redis/store";
import { encryptSecret } from "@/lib/security/crypto";
import { sendPushForOrderItem, sendPushToAdmins } from "@/lib/push/webpush";
import { logBotEvent, translateBotError } from "@/lib/bot/live-logs";
import { buyRaCatalogItem } from "@/lib/integrations/recargasamerica";
import { createRelsGiftOrder } from "@/lib/integrations/relsstore";
import {
  createHexzLikesOrder,
  createHexzOrder,
  getHexzOrderCodes,
} from "@/lib/integrations/hexz";

export interface DispatchResult {
  dispatched: boolean;
  provider?: string;
  providerRef?: string;
  completed?: boolean;
  error?: string;
}

function extractTargets(
  raw: Record<string, unknown> | null | undefined,
  expectedTargetFields?: string[]
) {
  const obj: Record<string, string> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (v !== null && v !== undefined && String(v).trim() !== "") {
        obj[k] = String(v).trim();
      }
    }
  }

  let playerId = "";
  let zoneId = "";
  let serverId = "";
  let region = "";
  let giftMessage = "";

  for (const [k, val] of Object.entries(obj)) {
    const lk = k.toLowerCase();
    if (!zoneId && /(zone|zona)/.test(lk)) {
      zoneId = val;
    } else if (!serverId && /(server|servidor)/.test(lk)) {
      serverId = val;
    } else if (!region && /region/.test(lk)) {
      region = val;
    } else if (!giftMessage && /(mensaje|gift_message|regalo)/.test(lk)) {
      giftMessage = val;
    } else if (!playerId && /(player|jugador|uid|account|user_id|usuario)/.test(lk)) {
      playerId = val;
    }
  }

  if (!playerId) {
    const firstNonMeta = Object.entries(obj).find(
      ([k]) => !/(zone|zona|server|servidor|region)/i.test(k)
    );
    if (firstNonMeta) playerId = firstNonMeta[1];
  }

  // Construye targetPayload compatible con Hexz (ej. si el campo se guardó como player_id_1 pero Hexz espera player_id o uid)
  const targetPayload: Record<string, string> = { ...obj };
  if (expectedTargetFields && expectedTargetFields.length > 0 && playerId) {
    const primaryExpected = expectedTargetFields[0];
    if (!targetPayload[primaryExpected]) {
      targetPayload[primaryExpected] = playerId;
    }
  }
  if (playerId && !targetPayload.player_id) {
    targetPayload.player_id = playerId;
  }

  return { playerId, zoneId, serverId, region, giftMessage, targetPayload };
}

/**
 * Despacha automáticamente una orden pagada/confirmada hacia el proveedor externo vinculado
 * (RecargasAmérica, Rels Store o Hexz Recargas / Hexz Likes).
 * Es idempotente y nunca lanza excepciones no controladas para no interrumpir el pago.
 */
export async function dispatchOrderToSupplier(orderId: string): Promise<DispatchResult> {
  const lockKey = `dispatch:order:${orderId}`;
  const gotLock = await acquireDistributedLock(lockKey, 45);
  if (!gotLock) {
    return { dispatched: false, error: "DISPATCH_IN_PROGRESS" };
  }

  const admin = getSupabaseAdminClient();
  try {
    const { data: orderRaw } = await admin
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    const order = orderRaw as (typeof orderRaw & { order_code?: string | null }) | null;
    if (!order) return { dispatched: false, error: "ORDER_NOT_FOUND" };

    // Solo despachar órdenes pagadas en estado processing y no despachadas aún
    if (order.status !== "processing") {
      return { dispatched: false, error: "ORDER_NOT_PROCESSING" };
    }
    if (order.admin_notes && order.admin_notes.includes("[SUPPLIER_REF:")) {
      return { dispatched: false, error: "ALREADY_DISPATCHED" };
    }

    const snap = (order.item_snapshot || {}) as {
      name?: string;
      external_provider?: string | null;
      external_product_id?: string | null;
      likes_amount?: number;
      provider?: string;
    };

    let provider = snap.external_provider || snap.provider || null;
    let externalProductId = snap.external_product_id || null;
    let expectedTargetFields: string[] = [];

    if (order.item_id) {
      const { data: itemRow } = await admin
        .from("catalog_items")
        .select("external_provider, external_product_id, external_meta")
        .eq("id", order.item_id)
        .maybeSingle();
      if (itemRow) {
        provider = provider || itemRow.external_provider;
        externalProductId = externalProductId || itemRow.external_product_id;
        const meta = (itemRow.external_meta || {}) as { target_fields?: string[] };
        if (Array.isArray(meta.target_fields)) {
          expectedTargetFields = meta.target_fields;
        }
      }
    }

    if (!provider) {
      return { dispatched: false };
    }

    const orderLabel = order.order_code || `#${order.id.slice(0, 8)}`;
    const customValues = (order.custom_field_values || {}) as Record<string, unknown>;
    const { playerId, zoneId, serverId, region, giftMessage, targetPayload } = extractTargets(
      customValues,
      expectedTargetFields
    );

    // -------------------------------------------------------------------------
    // 1. RECARGAS AMÉRICA
    // -------------------------------------------------------------------------
    if (provider === "recargas_america" && externalProductId) {
      const res = await buyRaCatalogItem({
        productId: Number(externalProductId),
        quantity: order.quantity || 1,
        playerId: playerId || undefined,
        zoneId: zoneId || undefined,
        serverId: serverId || undefined,
        idempotencyKey: order.id,
      });

      const pins = (res.delivery || [])
        .map((d) => d.key || d.serial || (d.username ? `${d.username}:${d.password || ""}` : ""))
        .filter(Boolean);

      if (pins.length > 0) {
        // Política de Pines Internos: el cliente NO ve el PIN; se guarda cifrado en private.order_internal_pins
        for (const pin of pins) {
          await admin.rpc("svc_insert_internal_pin" as never, {
            p_order_id: order.id,
            p_order_code: orderLabel,
            p_provider: "recargas_america",
            p_external_product_id: String(externalProductId),
            p_player_id: playerId || "N/A",
            p_pin_cipher: encryptSecret(pin),
            p_provider_order_ref: res.order_id,
          } as never);
        }
        await logBotEvent({
          source: "pin_bot",
          level: "info",
          orderId: order.id,
          orderCode: orderLabel,
          playerId: playerId || "N/A",
          title: `PIN recibido y guardado en bóveda (${pins.length})`,
          message: `El pedido ${orderLabel} generó ${pins.length} PIN(es) cifrado(s) para el ID ${playerId || "N/A"}. Quedó en estado Pendiente listo para el bot de redeempins.com.`,
        });
        await admin
          .from("orders")
          .update({
            delivery_message:
              "Pedido confirmado y en cola de canje automático en tu cuenta.",
            admin_notes: `[SUPPLIER_REF:ra:${res.order_id}] TX #${res.transaction_id} · ${pins.length} PIN(es) guardados en bóveda interna`,
          })
          .eq("id", order.id);

        return {
          dispatched: true,
          provider,
          providerRef: res.order_id,
          completed: false,
        };
      }

      const isDone = ["completed", "delivered", "success"].includes(
        String(res.status || "").toLowerCase()
      );
      await admin
        .from("orders")
        .update({
          status: isDone ? "completed" : "processing",
          completed_at: isDone ? new Date().toISOString() : null,
          delivery_message: isDone
            ? "¡Entrega completada! Tu recarga ya fue acreditada en tu cuenta."
            : "Tu pedido está en proceso de entrega en tu cuenta. Se completará automáticamente en instantes.",
          admin_notes: `[SUPPLIER_REF:ra:${res.order_id}] TX #${res.transaction_id} · Estado: ${res.status}`,
        })
        .eq("id", order.id);

      if (isDone) {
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

      await logBotEvent({
        source: "supplier_dispatch",
        level: isDone ? "success" : "info",
        orderId: order.id,
        orderCode: orderLabel,
        playerId: playerId || null,
        title: isDone ? "Recarga enviada y completada" : "Recarga enviada al proveedor",
        message: isDone
          ? `El pedido ${orderLabel} se completó automáticamente para el ID ${playerId || "N/A"}.`
          : `El pedido ${orderLabel} fue aceptado por el proveedor (Ref: ${res.order_id}) y está en proceso.`,
      });

      return {
        dispatched: true,
        provider,
        providerRef: res.order_id,
        completed: isDone,
      };
    }

    // -------------------------------------------------------------------------
    // 2. RELS STORE (Cajas, Pases y Fragmentos FF)
    // -------------------------------------------------------------------------
    if (provider === "rels_store" && externalProductId) {
      if (!playerId) {
        throw new Error("Falta el ID de jugador para despachar en Rels Store.");
      }

      let finalGiftMessage = giftMessage;
      if (!finalGiftMessage) {
        const [{ data: uProf }, { data: bSet }] = await Promise.all([
          admin
            .from("profiles")
            .select("default_gift_message" as never)
            .eq("id", order.user_id)
            .maybeSingle(),
          admin
            .from("branding_settings")
            .select("default_gift_message" as never)
            .eq("id", 1)
            .maybeSingle(),
        ]);
        finalGiftMessage =
          (uProf as { default_gift_message?: string | null } | null)?.default_gift_message ||
          (bSet as { default_gift_message?: string | null } | null)?.default_gift_message ||
          "";
      }

      const guaranteedGiftMessage =
        finalGiftMessage?.trim() || "Gracias por tu compra en ALV SHOP";

      const res = await createRelsGiftOrder({
        productoId: String(externalProductId),
        idJugador: playerId,
        cantidad: order.quantity || 1,
        referencia: orderLabel,
        mensajeRegalo: guaranteedGiftMessage,
      });

      const isDone = ["completado", "completed", "entregado"].includes(
        String(res.pedido.estado || "").toLowerCase()
      );
      await admin
        .from("orders")
        .update({
          status: isDone ? "completed" : "processing",
          completed_at: isDone ? new Date().toISOString() : null,
          delivery_message: isDone
            ? "¡Entrega completada! Tus artículos ya fueron enviados a tu cuenta."
            : "Tu pedido está en proceso de entrega en tu cuenta. Se completará automáticamente en instantes.",
          admin_notes: `[SUPPLIER_REF:rels:${res.pedido.codigo}] Estado: ${res.pedido.estado} · Jugador: ${res.pedido.jugador || playerId}`,
        })
        .eq("id", order.id);

      if (isDone) {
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

      return {
        dispatched: true,
        provider,
        providerRef: res.pedido.codigo,
        completed: isDone,
      };
    }

    // -------------------------------------------------------------------------
    // 3. HEXZ LIKES FREE FIRE
    // -------------------------------------------------------------------------
    if (provider === "hexz_likes" || snap.likes_amount) {
      if (!playerId) {
        throw new Error("Falta el UID de jugador para enviar Likes.");
      }
      const res = await createHexzLikesOrder({
        playerId,
        region: region || "US",
        quantity: Number(snap.likes_amount || 100),
        note: orderLabel,
        idempotencyKey: order.id,
      });

      const isDone = ["completed", "delivered"].includes(
        String(res.likes_order.status || "").toLowerCase()
      );
      await admin
        .from("orders")
        .update({
          status: isDone ? "completed" : "processing",
          completed_at: isDone ? new Date().toISOString() : null,
          delivery_message: isDone
            ? "¡Entrega completada! Los Likes ya fueron enviados a tu cuenta."
            : "Tu pedido de Likes está en proceso de entrega en tu cuenta.",
          admin_notes: `[SUPPLIER_REF:hexz_likes:${res.likes_order.reference_code}] ID: ${res.likes_order.id} · Estado: ${res.likes_order.status}`,
        })
        .eq("id", order.id);

      return {
        dispatched: true,
        provider: "hexz_likes",
        providerRef: res.likes_order.reference_code,
        completed: isDone,
      };
    }

    // -------------------------------------------------------------------------
    // 4. HEXZ RECARGAS (Catálogo y EVO)
    // -------------------------------------------------------------------------
    if (provider === "hexz" && externalProductId) {
      const res = await createHexzOrder({
        catalogItemId: String(externalProductId),
        quantity: order.quantity || 1,
        targetPayload: Object.keys(targetPayload).length > 0 ? targetPayload : undefined,
        note: orderLabel,
        idempotencyKey: order.id,
        onFailure: "refund",
      });

      const isDone = ["completed", "delivered"].includes(
        String(res.order.status || "").toLowerCase()
      );
      let deliveryMsg = isDone
        ? "¡Entrega completada! Tu recarga ya fue acreditada en tu cuenta."
        : "Tu pedido está en proceso de entrega en tu cuenta. Se completará automáticamente en instantes.";

      if (isDone) {
        try {
          const codesRes = await getHexzOrderCodes(res.order.id);
          const codes = codesRes.order.items.flatMap((i) => i.codes || []);
          if (codes.length > 0) {
            deliveryMsg = `¡Entrega completada! Códigos: ${codes.join(" · ")}`;
          }
        } catch {
          // No es un producto de códigos/PIN
        }
      }

      await admin
        .from("orders")
        .update({
          status: isDone ? "completed" : "processing",
          completed_at: isDone ? new Date().toISOString() : null,
          delivery_message: deliveryMsg,
          admin_notes: `[SUPPLIER_REF:hexz:${res.order.reference_code}] ID: ${res.order.id} · Estado: ${res.order.status}`,
        })
        .eq("id", order.id);

      if (isDone) {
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

      return {
        dispatched: true,
        provider,
        providerRef: res.order.reference_code,
        completed: isDone,
      };
    }

    return { dispatched: false };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Error desconocido en proveedor";
    console.error(`[dispatchOrderToSupplier] order=${orderId}`, errMsg);
    try {
      const { data: ord } = await admin
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();
      const ordTyped = ord as (typeof ord & { order_code?: string | null }) | null;
      const label = ordTyped?.order_code || `#${orderId.slice(0, 8)}`;
      const prevNotes = ordTyped?.admin_notes ? `${ordTyped.admin_notes}\n` : "";
      await admin
        .from("orders")
        .update({
          admin_notes: `${prevNotes}[SUPPLIER_ERROR] ${errMsg}`.slice(0, 1500),
        })
        .eq("id", orderId);

      const translated = translateBotError(errMsg);
      await logBotEvent({
        source: "supplier_dispatch",
        level: translated.level,
        orderId,
        orderCode: label,
        title: `${translated.title} (${label})`,
        message: translated.message,
        rawDetail: errMsg,
      });

      await sendPushToAdmins(
        "orders",
        {
          title: `${translated.title} · ${label}`,
          body: translated.message.slice(0, 130),
          url: "/admin/pines",
          tag: `dispatch-err-${orderId}`,
        },
        "order_created"
      );
    } catch {
      // ignore logging error
    }
    return { dispatched: false, error: errMsg };
  } finally {
    await releaseDistributedLock(lockKey);
  }
}
