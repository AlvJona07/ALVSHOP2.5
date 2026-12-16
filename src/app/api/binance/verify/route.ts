import { NextResponse, type NextRequest } from "next/server";
import Decimal from "decimal.js";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientIp } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import {
  acquireDistributedLock,
  cacheInvalidate,
  checkRateLimit,
  releaseDistributedLock,
} from "@/lib/redis/store";
import {
  findBinancePayTransaction,
  isBinanceBotConfigured,
} from "@/lib/binance/client";
import { sendPushToAdmins, sendPushToUser } from "@/lib/push/webpush";
import { dispatchOrderToSupplier } from "@/lib/integrations/dispatch";
import { logBotEvent } from "@/lib/bot/live-logs";

const VerifySchema = z.object({
  transactionId: z.string().trim().max(80),
  purpose: z.enum(["order", "topup"]),
  orderId: z.string().uuid().optional(),
  expectedUsdt: z.union([z.string(), z.number()]).optional(),
  receiptPath: z.string().trim().max(260).nullable().optional(),
});

const TX_ID_REGEX = /^[A-Za-z0-9_-]{6,64}$/;
const TOLERANCE_USDT = new Decimal("0.01");

export async function POST(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 });
  }

  // Nivel 1 Estricto: máx 6 intentos/min por usuario (Sección 6.7.1)
  const rl = await checkRateLimit("binance_verify", user.id);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos de verificación. Espera unos segundos." },
      { status: 429 }
    );
  }

  let body: z.infer<typeof VerifySchema>;
  try {
    body = VerifySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      {
        error:
          "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
      },
      { status: 400 }
    );
  }

  const cleanTxId = body.transactionId.replace(/\s+/g, "");
  const cleanReceipt = body.receiptPath ? sanitizePlainText(body.receiptPath, 260) : null;

  // Verificar el Switch Público del Bot (payment_methods.auto_verify)
  const adminCheck = getSupabaseAdminClient();
  const { data: pmConfig } = await adminCheck
    .from("payment_methods")
    .select("id, auto_verify")
    .eq("kind", "binance_pay")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const botPublicEnabled = Boolean(pmConfig?.auto_verify) && isBinanceBotConfigured();

  // Si el switch público está APAGADO (Modo Seguro), registra el comprobante en cola manual sin acreditar automáticamente
  if (!botPublicEnabled) {
    if (!cleanTxId && !cleanReceipt) {
      return NextResponse.json(
        { error: "Ingresa tu Transaction ID o sube la captura del comprobante." },
        { status: 400 }
      );
    }

    if (body.purpose === "order" && body.orderId) {
      const { data: orderRaw } = await adminCheck
        .from("orders")
        .select("*")
        .eq("id", body.orderId)
        .maybeSingle();
      const order = orderRaw as (typeof orderRaw & { order_code?: string | null }) | null;
      if (!order || order.user_id !== user.id) {
        return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
      }
      const upd: { payment_reference?: string; receipt_path?: string } = {};
      if (cleanTxId) upd.payment_reference = sanitizePlainText(cleanTxId, 120);
      if (cleanReceipt) upd.receipt_path = cleanReceipt;
      await adminCheck.from("orders").update(upd).eq("id", order.id);

      const code = order.order_code || `#${order.id.slice(0, 8)}`;
      void sendPushToAdmins("orders", {
        title: `Comprobante Binance (Manual) · ${code}`,
        body: `Ref: ${cleanTxId || "Captura adjunta"} — Bot público en pausa.`,
        url: "/admin/pedidos",
        tag: `binance-manual-${order.id}`,
      });
      return NextResponse.json({
        ok: true,
        mode: "manual_pending",
        orderId: order.id,
        orderCode: code,
        message: `Comprobante registrado en ${code}. La verificación automática está en pausa; un administrador confirmará tu pago.`,
      });
    }

    const amount = Number(body.expectedUsdt || 0);
    if (!Number.isFinite(amount) || amount < 1 || !pmConfig?.id) {
      return NextResponse.json(
        { error: "El monto mínimo de recarga es $1.00 USDT." },
        { status: 400 }
      );
    }
    const { data: topupId, error: topupErr } = await supabase.rpc("request_topup", {
      p_payment_method_id: pmConfig.id,
      p_amount_local: amount,
      p_reference: cleanTxId || "CAPTURA_BINANCE",
      p_receipt_path: cleanReceipt ?? undefined,
    });
    if (topupErr) {
      return NextResponse.json({ error: "No se pudo registrar la recarga manual." }, { status: 400 });
    }
    void sendPushToAdmins("wallet", {
      title: "Recarga Binance Pay (Manual)",
      body: `$${amount.toFixed(2)} USDT · Ref: ${cleanTxId || "Captura adjunta"}`,
      url: "/admin/saldo",
      tag: `topup-manual-${String(topupId)}`,
    });
    return NextResponse.json({
      ok: true,
      mode: "manual_pending",
      topupId,
      message: "Recarga enviada a verificación manual (Bot público pausado).",
    });
  }

  if (!TX_ID_REGEX.test(cleanTxId)) {
    return NextResponse.json(
      {
        error:
          "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
      },
      { status: 400 }
    );
  }

  const txLockKey = `binance:tx:${cleanTxId.toLowerCase()}`;
  const userLockKey = `binance:user:${user.id}`;

  // Bloqueo distribuido (SET NX) por transaction_id y user_id (Sección 6.6.4)
  const gotTxLock = await acquireDistributedLock(txLockKey, 15);
  if (!gotTxLock) {
    return NextResponse.json(
      { error: "Esta transacción ya se está verificando en este momento. Espera unos segundos." },
      { status: 409 }
    );
  }
  const gotUserLock = await acquireDistributedLock(userLockKey, 10);
  if (!gotUserLock) {
    await releaseDistributedLock(txLockKey);
    return NextResponse.json(
      { error: "Ya tienes una verificación en curso. Espera un instante." },
      { status: 409 }
    );
  }

  try {
    const admin = getSupabaseAdminClient();

    // 1. Pre-validar orden si es Checkout
    let expectedAmount: Decimal;
    let orderCodeLabel = "";
    if (body.purpose === "order") {
      if (!body.orderId) {
        return NextResponse.json({ error: "Falta el identificador de la orden." }, { status: 400 });
      }
      const { data: orderRaw } = await admin
        .from("orders")
        .select("*")
        .eq("id", body.orderId)
        .maybeSingle();

      const order = orderRaw as (typeof orderRaw & { order_code?: string | null }) | null;
      if (!order || order.user_id !== user.id) {
        return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
      }
      if (order.status !== "new" || order.payment_kind !== "binance_pay") {
        return NextResponse.json(
          { error: "Este pedido ya fue procesado o no corresponde a Binance Pay." },
          { status: 409 }
        );
      }
      expectedAmount = new Decimal(String(order.net_paid_amount));
      orderCodeLabel = order.order_code || `#${order.id.slice(0, 8)}`;
    } else {
      const requested = new Decimal(String(body.expectedUsdt || "1.00"));
      if (requested.lt("1.00")) {
        return NextResponse.json(
          { error: "El monto mínimo de recarga de billetera es 1.00 USDT." },
          { status: 400 }
        );
      }
      expectedAmount = requested;
    }

    // 2. Consulta criptográfica firmada (HMAC-SHA256) a GET /sapi/v1/pay/transactions
    let tx;
    try {
      tx = await findBinancePayTransaction(cleanTxId);
    } catch {
      return NextResponse.json(
        { error: "No pudimos conectar con Binance Pay en este instante. Intenta nuevamente." },
        { status: 502 }
      );
    }

    if (!tx) {
      return NextResponse.json(
        {
          code: "NOT_YET_REFLECTED",
          error:
            "Tu pago aún no figura en el sistema. Binance Pay suele demorar unos instantes. Intentando nuevamente en 10 segundos...",
        },
        { status: 202 }
      );
    }

    // 3. Matriz de Validación Obligatoria (4 Reglas con aritmética exacta Decimal.js)
    const txAmount = new Decimal(String(tx.amount || "0"));
    const txCurrency = String(tx.currency || "").toUpperCase();

    const notifyRejection = async (title: string, detail: string) => {
      await Promise.allSettled([
        logBotEvent({
          source: "binance_bot",
          level: "warning",
          orderId: body.purpose === "order" ? body.orderId || null : null,
          orderCode: orderCodeLabel || null,
          title,
          message: detail,
          rawDetail: `txId=${cleanTxId} user=${profile.email} amount=${txAmount.toFixed(2)} ${txCurrency}`,
        }),
        sendPushToAdmins(
          body.purpose === "order" ? "orders" : "wallet",
          {
            title: `${title}${orderCodeLabel ? ` · ${orderCodeLabel}` : ""}`,
            body: detail.slice(0, 140),
            url: body.purpose === "order" ? "/admin/pedidos" : "/admin/saldo",
            tag: `binance-reject-${cleanTxId}`,
          },
          "order_created"
        ),
      ]);
    };

    // Regla 1: Sentido del flujo (crédito entrante positivo)
    if (!txAmount.gt(0)) {
      const msg =
        "La transacción encontrada no corresponde a un pago entrante recibido en la cuenta de ALV SHOP.";
      await notifyRejection("Pago Binance rechazado (flujo saliente)", `${profile.email}: ${msg}`);
      return NextResponse.json({ error: msg }, { status: 422 });
    }

    // Regla 2: Moneda válida (USDT)
    if (txCurrency !== "USDT") {
      const msg = `Divisa inválida (${txCurrency || "desconocida"}). Solo se aceptan pagos en USDT.`;
      await notifyRejection("Pago Binance rechazado (divisa inválida)", `${profile.email}: ${msg}`);
      return NextResponse.json({ error: msg }, { status: 422 });
    }

    // Regla 3: Consistencia de monto (exacto o superior, con tolerancia de 0.01 USDT)
    if (body.purpose === "topup" && txAmount.lt("1.00")) {
      const msg = `Monto insuficiente. Tu recarga exige mínimo 1.00 USDT y se detectó una transferencia por ${txAmount.toFixed(2)} USDT. Contacta con soporte.`;
      await notifyRejection("Recarga Binance rechazada (monto menor a 1 USDT)", `${profile.email}: envió ${txAmount.toFixed(2)} USDT.`);
      return NextResponse.json({ error: msg }, { status: 422 });
    }

    if (txAmount.plus(TOLERANCE_USDT).lt(expectedAmount)) {
      const msg = `Monto insuficiente. Tu ${
        body.purpose === "order" ? "orden" : "recarga"
      } exige ${expectedAmount.toFixed(2)} USDT y se detectó una transferencia por ${txAmount.toFixed(2)} USDT. Contacta con soporte.`;
      await notifyRejection(
        "Pago Binance rechazado (monto insuficiente)",
        `${profile.email}: exigía ${expectedAmount.toFixed(2)} USDT y envió ${txAmount.toFixed(2)} USDT (ID ${cleanTxId}).`
      );
      return NextResponse.json({ error: msg }, { status: 422 });
    }

    // Regla 4: Idempotencia atómica en PostgreSQL (usamos orderId canónico de Binance
    // para que un mismo pago jamás pueda canjearse 2 veces usando orderId y transactionId)
    const canonicalTxId = String(tx.orderId || tx.transactionId).replace(/[^A-Za-z0-9]/g, "");
    const ip = getClientIp(req);

    const { data: redeemResult, error: redeemErr } = await admin.rpc("svc_redeem_binance_tx", {
      p_tx_id: canonicalTxId,
      p_user_id: user.id,
      p_purpose: body.purpose,
      p_order_id: body.purpose === "order" ? body.orderId! : (null as unknown as string),
      p_amount: Number(txAmount.toDecimalPlaces(4, Decimal.ROUND_DOWN).toFixed(4)),
      p_currency: "USDT",
      p_tolerance: 0.01,
      p_raw: {
        orderId: tx.orderId,
        transactionId: tx.transactionId,
        orderType: tx.orderType,
        transactionTime: tx.transactionTime,
        amount: tx.amount,
        currency: tx.currency,
        client_ip: ip,
        receipt_path: cleanReceipt,
      },
    });

    if (redeemErr) {
      const msg = redeemErr.message || "";
      if (msg.includes("TX_ALREADY_REDEEMED") || redeemErr.code === "23505") {
        await notifyRejection(
          "Alerta: Intento de reutilizar comprobante Binance",
          `${profile.email} intentó usar el Transaction ID ${canonicalTxId} que ya había sido acreditado previamente.`
        );
        return NextResponse.json(
          {
            error:
              "Este identificador de transacción ya fue validado y utilizado previamente. Operación denegada.",
          },
          { status: 409 }
        );
      }
      if (msg.includes("AMOUNT_INSUFFICIENT")) {
        return NextResponse.json(
          {
            error: `Monto insuficiente. Tu orden exige ${expectedAmount.toFixed(2)} USDT y se detectó una transferencia por ${txAmount.toFixed(2)} USDT. Contacta con soporte.`,
          },
          { status: 422 }
        );
      }
      if (msg.includes("TX_INVALID_FORMAT")) {
        return NextResponse.json(
          {
            error:
              "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
          },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { error: "No se pudo completar la acreditación atómica de la transacción." },
        { status: 400 }
      );
    }

    // Guardar captura en la orden/recarga si fue adjuntada por OCR
    if (cleanReceipt && body.purpose === "order" && body.orderId) {
      await admin.from("orders").update({ receipt_path: cleanReceipt }).eq("id", body.orderId);
    }

    await cacheInvalidate("alv:catalog:base:v1");

    // Notificaciones Push en tiempo real (Sección 3.2) + Despacho automático a proveedores
    if (body.purpose === "order") {
      const resObj = (redeemResult as { status?: string }) || {};
      let finalStatus = resObj.status || "processing";
      if (finalStatus === "processing" && body.orderId) {
        const dispatch = await dispatchOrderToSupplier(body.orderId);
        if (dispatch.completed) finalStatus = "completed";
      }

      await Promise.allSettled([
        logBotEvent({
          source: "binance_bot",
          level: "success",
          orderId: body.orderId || null,
          orderCode: orderCodeLabel,
          title: `Pago Binance Pay acreditado (${orderCodeLabel})`,
          message: `Se verificaron ${txAmount.toFixed(2)} USDT (Ref: ${canonicalTxId}) de ${profile.email}. Estado actual: ${finalStatus}.`,
        }),
        sendPushToUser(user.id, {
          title:
            finalStatus === "completed"
              ? `¡Pedido ${orderCodeLabel} Completado!`
              : `Pago Confirmado · ${orderCodeLabel}`,
          body:
            finalStatus === "completed"
              ? "Pago Binance Pay verificado y pedido entregado automáticamente."
              : `Pago de ${txAmount.toFixed(2)} USDT verificado vía Binance Pay. Tu pedido pasó a Procesando.`,
          url: "/perfil?tab=billetera",
          tag: `order-${body.orderId}`,
        }),
        sendPushToAdmins("orders", {
          title: `Binance Pay Verificado · ${orderCodeLabel}`,
          body: `${txAmount.toFixed(2)} USDT acreditados automáticamente (Ref: ${canonicalTxId}).`,
          url: "/admin/pedidos",
          tag: `admin-binance-${body.orderId}`,
        }),
      ]);

      return NextResponse.json({
        ok: true,
        mode: "verified",
        purpose: "order",
        orderId: body.orderId,
        orderCode: orderCodeLabel,
        transactionId: canonicalTxId,
        amountUsdt: txAmount.toFixed(2),
        status: finalStatus,
        message: `¡Pago de ${txAmount.toFixed(2)} USDT verificado al instante para ${orderCodeLabel}!`,
      });
    }

    // Recarga de billetera acreditada automáticamente
    void sendPushToUser(user.id, {
      title: "¡Recarga de Saldo Acreditada!",
      body: `Se acreditaron +${txAmount.toFixed(2)} USDT a tu billetera vía Bot Binance Pay.`,
      url: "/perfil?tab=billetera",
      tag: `topup-${canonicalTxId}`,
    });
    void sendPushToAdmins("wallet", {
      title: "Recarga Binance Pay Acreditada",
      body: `+${txAmount.toFixed(2)} USDT verificados automáticamente (Ref: ${canonicalTxId}).`,
      url: "/admin/saldo",
      tag: `admin-topup-${canonicalTxId}`,
    });

    return NextResponse.json({
      ok: true,
      mode: "verified",
      purpose: "topup",
      transactionId: canonicalTxId,
      amountUsdt: txAmount.toFixed(2),
      message: `¡Recarga de +${txAmount.toFixed(2)} USDT verificada y acreditada al instante!`,
    });
  } finally {
    await Promise.all([
      releaseDistributedLock(txLockKey),
      releaseDistributedLock(userLockKey),
    ]);
  }
}
