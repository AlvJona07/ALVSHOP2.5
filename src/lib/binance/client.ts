import crypto from "node:crypto";
import { fetch as undiciFetch, ProxyAgent, type Dispatcher } from "undici";
import { cacheGet, cacheSet } from "@/lib/redis/store";

const BINANCE_API_BASE = "https://api.binance.com";
const RECENT_TX_CACHE_KEY = "alv:binance:pay:recent:v1";
const RECENT_TX_CACHE_TTL_SEC = 7; // 5-10s TTL (Sección 4.2 / 6.7.1)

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

  const url = `${BINANCE_API_BASE}${path}?${queryString}&signature=${signature}`;
  const dispatcher = getProxyDispatcher();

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
      throw new Error(`BINANCE_INVALID_JSON_${res.status}`);
    }

    if (!res.ok) {
      const errObj = json as { code?: number; msg?: string };
      throw new Error(
        `BINANCE_API_ERROR:${errObj.code ?? res.status}:${errObj.msg || res.statusText}`
      );
    }

    return json as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Obtiene las últimas transacciones de Binance Pay (GET /sapi/v1/pay/transactions).
 * Cacheado en Redis/memoria por 7 segundos para proteger los límites de Binance.
 */
export async function fetchRecentBinancePayTransactions(
  bypassCache = false
): Promise<BinancePayTransaction[]> {
  if (!bypassCache) {
    const cached = await cacheGet<BinancePayTransaction[]>(RECENT_TX_CACHE_KEY);
    if (cached) return cached;
  }

  const payload = await binanceSignedGet<{
    code?: string;
    message?: string;
    data?: BinancePayTransaction[];
  }>("/sapi/v1/pay/transactions", { limit: 100 });

  if (payload.code && payload.code !== "000000") {
    throw new Error(`BINANCE_PAY_ERROR:${payload.code}:${payload.message || "unknown"}`);
  }

  const list = Array.isArray(payload.data) ? payload.data : [];
  await cacheSet(RECENT_TX_CACHE_KEY, list, RECENT_TX_CACHE_TTL_SEC);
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
  error?: string;
}> {
  const configured = isBinanceBotConfigured();
  const proxyConfigured = Boolean(process.env.STATIC_PROXY_URL?.trim());
  if (!configured) {
    return { ok: false, configured: false, proxyConfigured, error: "Credenciales no configuradas." };
  }

  try {
    const [restrictions, txs] = await Promise.all([
      binanceSignedGet<BinanceApiRestrictions>("/sapi/v1/account/apiRestrictions"),
      fetchRecentBinancePayTransactions(true),
    ]);

    const readOnlySafe =
      Boolean(restrictions.enableReading) &&
      !restrictions.enableSpotAndMarginTrading &&
      !restrictions.enableWithdrawals &&
      !restrictions.enableFutures &&
      !restrictions.enableInternalTransfer &&
      !restrictions.permitsUniversalTransfer;

    return {
      ok: true,
      configured: true,
      proxyConfigured,
      readOnlySafe,
      ipRestrict: Boolean(restrictions.ipRestrict),
      recentCount: txs.length,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      proxyConfigured,
      error: err instanceof Error ? err.message : "Error al consultar Binance API",
    };
  }
}
