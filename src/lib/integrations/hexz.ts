import { createHash, createHmac, randomUUID } from "node:crypto";
import { cacheGet, cacheSet } from "@/lib/redis/store";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";

const HEXZ_HOST = "https://distribution.hexzrecargas.com";

export interface HexzTargetFieldSchema {
  key: string;
  label: string;
  type: "text" | "select" | string;
  format?: string;
  min_length?: number;
  max_length?: number;
  options?: Array<string | { value: string; label?: string }>;
}

export interface HexzCatalogItem {
  product_id: string;
  sku: string;
  name: string;
  family_id: string;
  family_name: string;
  region: string;
  type: string;
  section: "recharge" | "evo" | "pass" | "pin" | "gift_card" | string;
  price: string;
  currency: string;
  requires_target: boolean;
  target_fields: string[];
  target_schema: HexzTargetFieldSchema[];
  min_quantity: number;
  max_quantity: number;
  accepts_gift_message: boolean;
  in_stock: boolean;
  available_stock: number | null;
  stock_by_region: Record<
    string,
    { product_id: string; available_stock: number | null; in_stock: boolean } | null
  > | null;
  status: string;
  logo_url: string | null;
}

export interface HexzLikesOptions {
  available: boolean;
  reason?: string | null;
  price_per_100: string;
  currency: string;
  min_quantity: number;
  max_quantity: number;
  step: number;
  daily_estimate: { min: number; max: number };
  regions: Array<{ code: string; name: string; catalog_region?: string }>;
}

export interface HexzValidatePlayerResult {
  success: boolean;
  status: "valid" | "invalid" | "unverified";
  reason?: string;
  product_id: string;
  retry_after?: number;
  expected_regions?: string[];
  region_product_id?: string | null;
  region_product_region?: string | null;
  region_in_stock?: boolean | null;
  region_available_stock?: number | null;
  player?: {
    name?: string | null;
    username?: string | null;
    user_id?: string | number | null;
    region?: string | null;
    level?: number | null;
    avatar_url?: string | null;
    clan?: string | null;
  };
}

/**
 * Divide la llave hxd_live_<id>_<secreto43> o hxd_test_<id>_<secreto43>
 * respetando que el secreto de 43 chars puede contener '_' o '-'.
 */
export function parseHexzKey(fullKey: string): {
  keyId: string;
  secret: string;
  isSandbox: boolean;
} {
  const clean = fullKey.trim();
  const match = clean.match(/^(hxd_(?:live|test)_[A-Za-z0-9]+)_(.+)$/);
  if (!match) {
    throw new Error("Formato de llave Hexz inválido (debe iniciar con hxd_live_ o hxd_test_).");
  }
  return {
    keyId: match[1],
    secret: match[2],
    isSandbox: match[1].startsWith("hxd_test_"),
  };
}

/**
 * Obtiene la llave privada de Hexz Recargas desde private.api_provider_credentials
 * (cifrada AES-256-GCM) o desde .env.local, respetando el estado is_active.
 */
export async function getHexzApiKey(ignoreActiveFlag = false): Promise<string | null> {
  try {
    const admin = getSupabaseAdminClient();
    const { data: integration } = await admin
      .from("external_integrations")
      .select("id, is_active")
      .ilike("base_url", "%distribution.hexzrecargas.com%")
      .limit(1)
      .maybeSingle();

    if (integration && !integration.is_active && !ignoreActiveFlag) {
      return null;
    }

    if (integration) {
      const { data: creds } = await admin.rpc("svc_get_integration_credentials", {
        p_integration_id: integration.id,
      });
      const keyRow = creds?.find((c) => c.key_name === "api_key");
      if (keyRow) return decryptSecret(keyRow.secret_cipher);
    }
  } catch {
    // fallback to env
  }

  return process.env.HEXZ_API_KEY?.trim() || null;
}

/**
 * Ejecuta una petición firmada HMAC-SHA256 contra Hexz Recargas (Forma firmada recomendada).
 * El secreto jamás viaja en los headers HTTP.
 */
async function hexzSignedFetch<T>(
  method: "GET" | "POST",
  apiPathWithQuery: string,
  options: {
    body?: Record<string, unknown>;
    idempotencyKey?: string;
    ignoreActiveFlag?: boolean;
  } = {}
): Promise<T> {
  const fullKey = await getHexzApiKey(Boolean(options.ignoreActiveFlag));
  if (!fullKey) {
    throw new Error("HEXZ_API_KEY_NOT_CONFIGURED");
  }

  const { keyId, secret } = parseHexzKey(fullKey);
  const fullPath = apiPathWithQuery.startsWith("/api/v1")
    ? apiPathWithQuery
    : `/api/v1${apiPathWithQuery}`;
  const rawBody = options.body ? JSON.stringify(options.body) : "";
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = randomUUID().replace(/-/g, "");
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const base = [ts, nonce, method, fullPath, bodyHash].join("\n");
  const signature = createHmac("sha256", secret).update(base).digest("hex");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(`${HEXZ_HOST}${fullPath}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Hexz-Key": keyId,
        "X-Hexz-Timestamp": ts,
        "X-Hexz-Nonce": nonce,
        "X-Hexz-Signature": signature,
        ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
      },
      body: rawBody || undefined,
      redirect: "manual",
      signal: controller.signal,
    });

    const json = (await res.json()) as T & {
      error?: { code?: string; message?: string; message_es?: string; request_id?: string };
    };

    if (!res.ok) {
      const errMsg =
        json?.error?.message_es ||
        json?.error?.message ||
        json?.error?.code ||
        `HTTP_${res.status}`;
      throw new Error(errMsg);
    }

    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function pingHexz(ignoreActiveFlag = false) {
  return hexzSignedFetch<{ ok: boolean; request_id: string }>("GET", "/ping", {
    ignoreActiveFlag,
  });
}

export async function getHexzBalance(ignoreActiveFlag = false) {
  return hexzSignedFetch<{
    available_balance: string;
    held_balance: string;
    total_balance: string;
    currency: string;
  }>("GET", "/balance", { ignoreActiveFlag });
}

/**
 * Busca en el catálogo de Hexz (9,600+ productos) con filtros del servidor y paginación.
 */
export async function searchHexzCatalog(
  filters: {
    q?: string;
    family?: string;
    region?: string;
    section?: string;
    limit?: number;
    cursor?: string;
    out_of_stock?: "show" | "hide";
  } = {},
  ignoreActiveFlag = false
): Promise<{
  items: HexzCatalogItem[];
  pagination?: { limit: number; total: number; next_cursor: string | null };
}> {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.family?.trim()) params.set("family", filters.family.trim());
  if (filters.region?.trim()) params.set("region", filters.region.trim().toUpperCase());
  if (filters.section?.trim() && filters.section !== "all") {
    params.set("section", filters.section.trim());
  }
  params.set("limit", String(Math.min(Math.max(filters.limit || 100, 1), 250)));
  if (filters.cursor?.trim()) params.set("cursor", filters.cursor.trim());
  if (filters.out_of_stock) params.set("out_of_stock", filters.out_of_stock);

  const qs = params.toString();
  const cacheKey = `alv:hexz:cat:${qs}`;
  if (!ignoreActiveFlag) {
    const cached = await cacheGet<{
      items: HexzCatalogItem[];
      pagination?: { limit: number; total: number; next_cursor: string | null };
    }>(cacheKey);
    if (cached) return cached;
  }

  const res = await hexzSignedFetch<{
    items: HexzCatalogItem[];
    pagination?: { limit: number; total: number; next_cursor: string | null };
  }>("GET", `/catalog?${qs}`, { ignoreActiveFlag });

  await cacheSet(cacheKey, res, 300); // 5 min caché
  return res;
}

/**
 * Opciones y precios en vivo para Likes de Free Fire (GET /api/v1/likes/options).
 */
export async function getHexzLikesOptions(
  bypassCache = false
): Promise<HexzLikesOptions> {
  const cacheKey = "alv:hexz:likes_options:v1";
  if (!bypassCache) {
    const cached = await cacheGet<HexzLikesOptions>(cacheKey);
    if (cached) return cached;
  }
  const data = await hexzSignedFetch<HexzLikesOptions>("GET", "/likes/options", {
    ignoreActiveFlag: bypassCache,
  });
  await cacheSet(cacheKey, data, 300);
  return data;
}

/**
 * Valida cuenta de jugador (Free Fire, Roblox @usuario, etc.) — POST /api/v1/player/validate.
 */
export async function validateHexzPlayer(
  productId: string,
  targetPayload: Record<string, string>
): Promise<HexzValidatePlayerResult> {
  return hexzSignedFetch<HexzValidatePlayerResult>("POST", "/player/validate", {
    body: {
      product_id: productId,
      target_payload: targetPayload,
    },
  });
}

/**
 * Crea un pedido en Hexz con Idempotency-Key obligatoria (POST /api/v1/orders).
 */
export async function createHexzOrder(params: {
  catalogItemId: string;
  quantity?: number;
  targetPayload?: Record<string, string>;
  giftMessage?: string;
  note?: string;
  idempotencyKey: string;
  onFailure?: "retry" | "refund";
}) {
  const line: Record<string, unknown> = {
    catalog_item_id: params.catalogItemId,
    quantity: params.quantity || 1,
  };
  if (params.targetPayload && Object.keys(params.targetPayload).length > 0) {
    line.target_payload = params.targetPayload;
  }
  if (params.giftMessage?.trim()) {
    line.gift_message = params.giftMessage.trim().slice(0, 120);
  }

  return hexzSignedFetch<{
    order: {
      id: string;
      reference_code: string;
      status: string;
      total_amount: string;
      currency: string;
    };
  }>("POST", "/orders", {
    body: {
      items: [line],
      ...(params.note ? { note: params.note.slice(0, 120) } : {}),
      ...(params.onFailure ? { on_failure: params.onFailure } : {}),
    },
    idempotencyKey: params.idempotencyKey,
  });
}

export async function getHexzOrder(orderIdOrRef: string) {
  return hexzSignedFetch<{ order: Record<string, unknown> }>(
    "GET",
    `/orders/${encodeURIComponent(orderIdOrRef)}`
  );
}

export async function getHexzOrderCodes(orderIdOrRef: string) {
  return hexzSignedFetch<{
    order: { order_id: string; items: Array<{ id: string; codes: string[] }> };
  }>("GET", `/orders/${encodeURIComponent(orderIdOrRef)}/codes`);
}

export async function createHexzLikesOrder(params: {
  playerId: string;
  region: string;
  quantity: number;
  note?: string;
  idempotencyKey: string;
}) {
  return hexzSignedFetch<{
    likes_order: {
      id: string;
      reference_code: string;
      status: string;
      total_amount: string;
      currency: string;
    };
  }>("POST", "/likes", {
    body: {
      player_id: params.playerId,
      region: params.region,
      quantity: params.quantity,
      ...(params.note ? { note: params.note.slice(0, 120) } : {}),
    },
    idempotencyKey: params.idempotencyKey,
  });
}
