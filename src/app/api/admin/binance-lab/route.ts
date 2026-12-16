import { NextResponse, type NextRequest } from "next/server";
import Decimal from "decimal.js";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import {
  fetchRecentBinancePayTransactions,
  findBinancePayTransaction,
  formatBinancePayDescription,
  getBinanceAccountInfo,
  isBinanceBotConfigured,
  translateBinanceError,
} from "@/lib/binance/client";

const LabSimulateSchema = z.object({
  transactionId: z.string().trim().min(1).max(80),
  amounts: z.array(z.union([z.string(), z.number()])).min(1).max(20),
  purpose: z.enum(["order", "topup"]).default("order"),
});

const TOLERANCE_USDT = new Decimal("0.01");

/**
 * GET: Devuelve el estado del switch público (payment_methods.auto_verify)
 *      y opcionalmente las últimas transacciones recientes de Binance Pay (?recent=1)
 *      para facilitar pruebas en el Laboratorio sin afectar la base de datos.
 */
export async function GET(req: NextRequest) {
  try {
    await requireAdminContext("integrations");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const admin = getSupabaseAdminClient();
  const { data: pm } = await admin
    .from("payment_methods")
    .select("id, auto_verify, is_active, binance_pay_id, binance_email")
    .eq("kind", "binance_pay")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const includeRecent = req.nextUrl.searchParams.get("recent") === "1";
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") || 20);
  const txLimit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(100, Math.floor(rawLimit)))
    : 20;
  let recentTransactions: Array<{
    orderId: string;
    transactionId: string;
    amount: string;
    currency: string;
    orderType: string;
    transactionTime: number;
    isIncoming: boolean;
    note: string | null;
    description: string;
    payerName: string | null;
    payerBinanceId: number | null;
    receiverName: string | null;
    uid: number | null;
  }> = [];
  let recentError: string | null = null;
  let accountUid: number | null = null;

  if (isBinanceBotConfigured()) {
    const accountInfo = await getBinanceAccountInfo();
    if (accountInfo?.uid) accountUid = accountInfo.uid;

    if (includeRecent) {
      try {
        const list = await fetchRecentBinancePayTransactions(true, txLimit);
        if (!accountUid) {
          const foundUid = list.find((t) => typeof t.uid === "number")?.uid;
          if (foundUid) accountUid = foundUid;
        }
        recentTransactions = list.slice(0, txLimit).map((tx) => ({
          orderId: tx.orderId,
          transactionId: tx.transactionId,
          amount: tx.amount,
          currency: tx.currency,
          orderType: tx.orderType,
          transactionTime: tx.transactionTime,
          isIncoming: Number(tx.amount) > 0,
          note: tx.note?.trim() || null,
          description: formatBinancePayDescription(tx),
          payerName: tx.payerInfo?.name?.trim() || null,
          payerBinanceId: tx.payerInfo?.binanceId ?? null,
          receiverName: tx.receiverInfo?.name?.trim() || null,
          uid: typeof tx.uid === "number" ? tx.uid : null,
        }));
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : "Error al leer Binance Pay";
        recentError = translateBinanceError(rawMsg);
      }
    }
  }

  return NextResponse.json({
    configured: isBinanceBotConfigured(),
    publicEnabled: Boolean(pm?.auto_verify),
    paymentMethodId: pm?.id || null,
    binancePayId: pm?.binance_pay_id || null,
    binanceEmail: pm?.binance_email || null,
    accountUid,
    txLimit,
    recentTransactions,
    recentError,
  });
}

/**
 * PATCH: Switch ON/OFF para activar o pausar el Bot Verificador Binance Pay al público.
 * Cuando está en OFF (false), los clientes siguen pudiendo enviar su comprobante
 * pero pasa a revisión manual del administrador sin acreditación automática.
 */
export async function PATCH(req: NextRequest) {
  try {
    await requireAdminContext("integrations");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = (await req.json()) as { publicEnabled?: boolean };
  if (typeof body.publicEnabled !== "boolean") {
    return NextResponse.json({ error: "Parámetro publicEnabled requerido." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const { error } = await admin
    .from("payment_methods")
    .update({ auto_verify: body.publicEnabled })
    .eq("kind", "binance_pay");

  if (error) {
    return NextResponse.json({ error: "No se pudo actualizar el switch del bot." }, { status: 500 });
  }

  await cacheInvalidate("alv:bootstrap:v1");

  return NextResponse.json({
    ok: true,
    publicEnabled: body.publicEnabled,
    message: body.publicEnabled
      ? "Bot Verificador Binance Pay ACTIVADO al público."
      : "Bot Verificador Binance Pay PAUSADO (modo seguro: pasa a verificación manual).",
  });
}

/**
 * POST: Laboratorio de Pruebas (100% Dry-Run / Simulación).
 * Consulta la transacción real en Binance y evalúa la matriz de 4 reglas
 * contra 1 o varios montos SIN acreditar saldo, SIN modificar pedidos y SIN marcar como REDEEMED.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAdminContext("integrations");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  if (!isBinanceBotConfigured()) {
    return NextResponse.json(
      { error: "BINANCE_API_KEY y BINANCE_SECRET_KEY no están configuradas en el servidor." },
      { status: 400 }
    );
  }

  let body: z.infer<typeof LabSimulateSchema>;
  try {
    body = LabSimulateSchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "Ingresa un Transaction ID y al menos un monto válido en USDT." },
      { status: 400 }
    );
  }

  const cleanTxId = body.transactionId.replace(/\s+/g, "");
  const formatValid = /^[A-Za-z0-9_-]{6,64}$/.test(cleanTxId);
  if (!formatValid) {
    return NextResponse.json({
      dryRun: true,
      found: false,
      formatValid: false,
      clientMessage:
        "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
      results: [],
    });
  }

  let tx;
  try {
    tx = await findBinancePayTransaction(cleanTxId);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Error al conectar con Binance Core API.";
    return NextResponse.json(
      {
        error: translateBinanceError(rawMsg),
      },
      { status: 502 }
    );
  }

  if (!tx) {
    return NextResponse.json({
      dryRun: true,
      found: false,
      formatValid: true,
      clientMessage:
        "Tu pago aún no figura en el sistema. Binance Pay suele demorar unos instantes. Intentando nuevamente en 10 segundos...",
      results: [],
    });
  }

  const admin = getSupabaseAdminClient();
  const canonicalTxId = String(tx.orderId || tx.transactionId).replace(/[^A-Za-z0-9]/g, "");
  const { data: alreadyRedeemed } = await admin.rpc("svc_is_binance_tx_redeemed", {
    p_tx_id: canonicalTxId,
  });

  const txAmount = new Decimal(String(tx.amount || "0"));
  const txCurrency = String(tx.currency || "").toUpperCase();
  const isIncoming = txAmount.gt(0);
  const isUsdt = txCurrency === "USDT";
  const isRedeemed = Boolean(alreadyRedeemed);

  const results = body.amounts.map((rawAmt) => {
    const cleaned = String(rawAmt).trim().replace(",", ".");
    let expected: Decimal;
    try {
      expected = new Decimal(cleaned);
    } catch {
      return {
        expectedUsdt: cleaned,
        approved: false,
        reason: "Monto de prueba inválido",
      };
    }

    if (!isIncoming) {
      return {
        expectedUsdt: expected.toFixed(2),
        approved: false,
        reason: "Rechazado: es un pago saliente (monto negativo), no un crédito entrante.",
      };
    }
    if (!isUsdt) {
      return {
        expectedUsdt: expected.toFixed(2),
        approved: false,
        reason: `Rechazado: divisa detectada ${txCurrency}, se exige USDT.`,
      };
    }
    if (isRedeemed) {
      return {
        expectedUsdt: expected.toFixed(2),
        approved: false,
        reason:
          "Rechazado: este identificador ya figura como REDEEMED (utilizado previamente en BD).",
      };
    }
    if (body.purpose === "topup" && (expected.lt("1.00") || txAmount.lt("1.00"))) {
      return {
        expectedUsdt: expected.toFixed(2),
        approved: false,
        reason: `Rechazado: la recarga mínima de billetera es 1.00 USDT (detectado: ${txAmount.toFixed(2)} USDT).`,
      };
    }
    if (txAmount.plus(TOLERANCE_USDT).lt(expected)) {
      return {
        expectedUsdt: expected.toFixed(2),
        approved: false,
        reason: `Monto insuficiente. Exige ${expected.toFixed(2)} USDT y se detectó ${txAmount.toFixed(2)} USDT.`,
      };
    }

    return {
      expectedUsdt: expected.toFixed(2),
      approved: true,
      reason: `APROBADO (simulación): ${txAmount.toFixed(2)} USDT cubre ${expected.toFixed(2)} USDT.`,
    };
  });

  return NextResponse.json({
    dryRun: true,
    found: true,
    formatValid: true,
    transaction: {
      orderId: tx.orderId,
      transactionId: tx.transactionId,
      canonicalId: canonicalTxId,
      amount: tx.amount,
      currency: txCurrency,
      orderType: tx.orderType,
      transactionTime: tx.transactionTime,
      note: tx.note?.trim() || null,
      description: formatBinancePayDescription(tx),
      payerName: tx.payerInfo?.name?.trim() || null,
      receiverName: tx.receiverInfo?.name?.trim() || null,
      uid: typeof tx.uid === "number" ? tx.uid : null,
    },
    rules: {
      isIncoming,
      isUsdt,
      notRedeemed: !isRedeemed,
    },
    results,
  });
}
