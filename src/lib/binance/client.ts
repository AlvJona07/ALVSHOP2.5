import crypto from "node:crypto";
import { fetch as undiciFetch, ProxyAgent, type Dispatcher } from "undici";
import { cacheGet, cacheSet } from "@/lib/redis/store";

const BINANCE_API_BASES = [
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api4.binance.com",
];
const RECENT_TX_CACHE_KEY = "alv:binance:pay:recent:v1";
const RECENT_TX_CACHE_TTL_SEC = 7; // 5-10s TTL (Sección 4.2 / 6.7.1)
const ACCOUNT_INFO_CACHE_KEY = "alv:binance:account:info:v1";
const ACCOUNT_INFO_CACHE_TTL_SEC = 300; // 5 min

export function translateBinanceError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("restricted location") || lower.includes("eligibility") || lower.includes("_451")) {
    return "Binance bloqueó temporalmente la región del servidor (restricción geográfica HTTP 451). Ya configuramos el servidor en São Paulo (gru1); espera 1-2 minutos a que Vercel termine el redespliegue o configura STATIC_PROXY_URL.";
  }
  if (lower.includes("invalid api-key") || lower.includes("-2015")) {
    return "API Key inválida, sin permisos de lectura o bloqueada por restricción de IP en Binance (-2015).";
  }
  if (lower.includes("signature for this request is not valid") || lower.includes("-1022")) {
    return "Firma HMAC-SHA256 inválida: verifica que BINANCE_SECRET_KEY coincida exactamente con la API Key.";
  }
  if (lower.includes("timestamp for this request") || lower.includes("-1021")) {
    return "Desfase de reloj con Binance (-1021). Intenta nuevamente en unos segundos.";
  }
  return raw;
}

export function formatBinancePayDescription(tx: BinancePayTransaction): string {
  const parts: string[] = [];
  if (tx.note && tx.note.trim()) {
    parts.push(tx.note.trim());
  }
  const payer = tx.payerInfo?.name?.trim();
  const receiver = tx.receiverInfo?.name?.trim();
  if (Number(tx.amount) > 0 && payer) {
    parts.push(`De: ${payer}`);
  } else if (Number(tx.amount) < 0 && receiver) {
    parts.push(`Para: ${receiver}`);
  }
  if (parts.length === 0) {
    return tx.orderType || "Transferencia Binance Pay";
  }
  return parts.join(" · ");
}

export interface BinancePayTransaction {
  uid?: number;
  counterpartyId?: number;
  orderId: string;
  transactionId: string;
  orderType: string;
  transactionTime: number;
  amount: string;
  currency: string;
  note?: string;
  walletType?: number;
  payerInfo?: {
    name?: string;
    type?: string;
    binanceId?: number;
  };
  receiverInfo?: {
    name?: string;
    type?: string;
    binanceId?: number;
  };
}

export interface BinanceApiRestrictions {
  ipRestrict: boolean;
  enableReading: boolean;
  enableSpotAndMarginTrading: boolean;
  enableWithdrawals: boolean;
  enableFutures: boolean;
  enableInternalTransfer: boolean;
  permitsUniversalTransfer: boolean;
}

let cachedProxyDispatcher: Dispatcher | undefined;
let cachedProxyUrl: string | undefined;

function getProxyDispatcher(): Dispatcher | undefined {
  const proxyUrl = process.env.STATIC_PROXY_URL?.trim();
  if (!proxyUrl) return undefined;
  if (cachedProxyDispatcher && cachedProxyUrl === proxyUrl) {
    return cachedProxyDispatcher;
  }
  cachedProxyUrl = proxyUrl;
  cachedProxyDispatcher = new ProxyAgent(proxyUrl);
  return cachedProxyDispatcher;
}

export function isBinanceBotConfigured(): boolean {
  return Boolean(
    process.env.BINANCE_API_KEY?.trim() && process.env.BINANCE_SECRET_KEY?.trim()
  );
}

/**
 * Ejecuta una consulta GET firmada con HMAC-SHA256 contra Binance Core API,
 * enrutada por STATIC_PROXY_URL cuando está configurado (Vercel IP fija).
 */
async function binanceSignedGet<T>(
  path: string,
  params: Record<string, string | number> = {}
): Promise<T> {
  const apiKey = process.env.BINANCE_API_KEY?.trim();
  const apiSecret = process.env.BINANCE_SECRET_KEY?.trim();
  if (!apiKey || !apiSecret) {
    throw new Error("BINANCE_NOT_CONFIGURED");
  }

  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    search.set(k, String(v));
  }
  search.set("recvWindow", "10000");
  search.set("timestamp", String(Date.now()));

  const queryString = search.toString();
  const signature = crypto
    .createHmac("sha256", apiSecret)
    .update(queryString)
    .digest("hex");

  const dispatcher = getProxyDispatcher();
  let lastError: Error | null = null;

  for (const base of BINANCE_API_BASES) {
    const url = `${base}${path}?${queryString}&signature=${signature}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await undiciFetch(url, {
        method: "GET",
        headers: {
          "X-MBX-APIKEY": apiKey,
          Accept: "application/json",
        },
        dispatcher,
        signal: controller.signal,
      });

      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        lastError = new Error(`BINANCE_INVALID_JSON_${res.status}`);
        if (res.status >= 500 || res.status === 451) continue;
        throw lastError;
      }

      if (!res.ok) {
        const errObj = json as { code?: number; msg?: string };
        lastError = new Error(
          `BINANCE_API_ERROR:${errObj.code ?? res.status}:${errObj.msg || res.statusText}`
        );
        if (res.status >= 500 || res.status === 451) continue;
        throw lastError;
      }

      return json as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Error al consultar Binance API");
      const msg = lastError.message.toLowerCase();
      if (
        msg.includes("restricted location") ||
        msg.includes("eligibility") ||
        msg.includes("abort") ||
        msg.includes("fetch failed")
      ) {
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error("No se pudo conectar con Binance API.");
}

/**
 * Obtiene información básica de la cuenta Binance (UID y tipo de cuenta).
 * Cacheado 5 minutos; retorna null si la API Key no tiene permiso Spot/Account.
 */
export async function getBinanceAccountInfo(): Promise<{
  uid?: number;
  accountType?: string;
} | null> {
  if (!isBinanceBotConfigured()) return null;
  const cached = await cacheGet<{ uid?: number; accountType?: string }>(ACCOUNT_INFO_CACHE_KEY);
  if (cached) return cached;

  try {
    const data = await binanceSignedGet<{ uid?: number; accountType?: string }>("/api/v3/account");
    const info = {
      uid: typeof data.uid === "number" ? data.uid : undefined,
      accountType: data.accountType,
    };
    await cacheSet(ACCOUNT_INFO_CACHE_KEY, info, ACCOUNT_INFO_CACHE_TTL_SEC);
    return info;
  } catch {
    return null;
  }
}

/**
 * Obtiene las últimas transacciones de Binance Pay (GET /sapi/v1/pay/transactions).
 * Cacheado en Redis/memoria por 7 segundos para proteger los límites de Binance.
 */
export async function fetchRecentBinancePayTransactions(
  bypassCache = false,
  limit = 100
): Promise<BinancePayTransaction[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit || 100)));
  if (!bypassCache && safeLimit <= 100) {
    const cached = await cacheGet<BinancePayTransaction[]>(RECENT_TX_CACHE_KEY);
    if (cached) return cached.slice(0, safeLimit);
  }

  const payload = await binanceSignedGet<{
    code?: string;
    message?: string;
    data?: BinancePayTransaction[];
  }>("/sapi/v1/pay/transactions", { limit: safeLimit });

  if (payload.code && payload.code !== "000000") {
    throw new Error(`BINANCE_PAY_ERROR:${payload.code}:${payload.message || "unknown"}`);
  }

  const list = Array.isArray(payload.data) ? payload.data : [];
  if (safeLimit === 100) {
    await cacheSet(RECENT_TX_CACHE_KEY, list, RECENT_TX_CACHE_TTL_SEC);
  }
  return list;
}

/**
 * Busca una transacción en Binance Pay coincidiendo por orderId o transactionId.
 * Si no está en caché, intenta una lectura fresca directa a Binance.
 */
export async function findBinancePayTransaction(
  candidateId: string
): Promise<BinancePayTransaction | null> {
  const normalized = candidateId.trim().toLowerCase();
  const matchFn = (tx: BinancePayTransaction) =>
    tx.orderId?.trim().toLowerCase() === normalized ||
    tx.transactionId?.trim().toLowerCase() === normalized;

  const cachedList = await fetchRecentBinancePayTransactions(false);
  const fromCache = cachedList.find(matchFn);
  if (fromCache) return fromCache;

  const freshList = await fetchRecentBinancePayTransactions(true);
  return freshList.find(matchFn) || null;
}

/**
 * Verifica salud, conectividad y permisos de solo lectura de la API Key de Binance.
 */
export async function checkBinanceBotHealth(): Promise<{
  ok: boolean;
  configured: boolean;
  proxyConfigured: boolean;
  readOnlySafe?: boolean;
  ipRestrict?: boolean;
  recentCount?: number;
  accountUid?: number | null;
  error?: string;
}> {
  const configured = isBinanceBotConfigured();
  const proxyConfigured = Boolean(process.env.STATIC_PROXY_URL?.trim());
  if (!configured) {
    return { ok: false, configured: false, proxyConfigured, error: "Credenciales no configuradas." };
  }

  try {
    const [restrictions, txs, accountInfo] = await Promise.all([
      binanceSignedGet<BinanceApiRestrictions>("/sapi/v1/account/apiRestrictions"),
      fetchRecentBinancePayTransactions(true),
      getBinanceAccountInfo(),
    ]);

    const readOnlySafe =
      Boolean(restrictions.enableReading) &&
      !restrictions.enableSpotAndMarginTrading &&
      !restrictions.enableWithdrawals &&
      !restrictions.enableFutures &&
      !restrictions.enableInternalTransfer &&
      !restrictions.permitsUniversalTransfer;

    const accountUid = accountInfo?.uid ?? txs.find((t) => typeof t.uid === "number")?.uid ?? null;

    return {
      ok: true,
      configured: true,
      proxyConfigured,
      readOnlySafe,
      ipRestrict: Boolean(restrictions.ipRestrict),
      recentCount: txs.length,
      accountUid,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Error al consultar Binance API";
    return {
      ok: false,
      configured: true,
      proxyConfigured,
      error: translateBinanceError(rawMsg),
    };
  }
}
