import crypto from "node:crypto";
import { cacheGet, cacheSet } from "@/lib/redis/store";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";

const RA_BASE_URL = "https://panel.recargasamerica.com/api/v1";

export interface RaCategoryTag {
  id: number;
  slug: string;
  name: string;
  sort_order: number;
}

export interface RaCatalogProduct {
  id: number;
  sku: string;
  name: string;
  type: "recharge" | "pin" | "game" | "streaming" | string;
  categories?: RaCategoryTag[];
  price: number;
  required_fields?: string[];
  field_options?: Record<string, string[]>;
  multi_recharge?: unknown;
}

export async function getRaApiKey(ignoreActiveFlag = false): Promise<string | null> {
  try {
    const admin = getSupabaseAdminClient();
    const { data: integration } = await admin
      .from("external_integrations")
      .select("id, is_active")
      .ilike("base_url", "%panel.recargasamerica.com%")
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

  return process.env.RECARGAS_AMERICA_API_KEY?.trim() || null;
}

async function raFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    idempotencyKey?: string;
    ignoreActiveFlag?: boolean;
  } = {}
): Promise<T> {
  const apiKey = await getRaApiKey(Boolean(options.ignoreActiveFlag));
  if (!apiKey) {
    throw new Error("RA_API_KEY_NOT_CONFIGURED");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const res = await fetch(`${RA_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: "manual",
  });

  const json = (await res.json()) as {
    success?: boolean;
    data?: T;
    code?: string;
    error?: string;
    message?: string;
  };

  if (!res.ok || !json.success || json.data === undefined) {
    const code = json.code || `HTTP_${res.status}`;
    const msg = json.error || json.message || code;
    const err = new Error(`${code}: ${msg}`);
    throw err;
  }

  return json.data;
}

export async function getRaWallet(ignoreActiveFlag = false) {
  return raFetch<{ balance: number; currency: string }>("/wallet", {
    ignoreActiveFlag,
  });
}

export async function getRaCatalog(bypassCache = false): Promise<RaCatalogProduct[]> {
  const cacheKey = "alv:ra:catalog:v1";
  if (!bypassCache) {
    const cached = await cacheGet<RaCatalogProduct[]>(cacheKey);
    if (cached) return cached;
  }

  const data = await raFetch<RaCatalogProduct[]>("/products/catalog", {
    ignoreActiveFlag: bypassCache,
  });
  await cacheSet(cacheKey, data, 900); // 15 min
  return data;
}

export async function validateRaAccount(
  productId: number,
  serviceUserId: string,
  zoneId?: string
) {
  return raFetch<{
    supported: boolean;
    status?: boolean;
    account_name?: string;
    message?: string;
  }>("/catalog/validate", {
    method: "POST",
    body: {
      product_id: productId,
      service_user_id: serviceUserId,
      ...(zoneId ? { zone_id: zoneId } : {}),
    },
  });
}

export async function buyRaCatalogItem(params: {
  productId: number;
  quantity?: number;
  playerId?: string;
  zoneId?: string;
  serverId?: string;
  promoCode?: string;
  idempotencyKey?: string;
}) {
  const key = params.idempotencyKey || crypto.randomUUID();
  return raFetch<{
    transaction_id: number;
    order_id: string;
    status: string;
    amount_charged: number;
    item: string;
    delivery?: { key?: string; serial?: string; username?: string; password?: string }[];
  }>("/buy/catalog", {
    method: "POST",
    idempotencyKey: key,
    body: {
      product_id: params.productId,
      ...(params.quantity ? { quantity: params.quantity } : {}),
      ...(params.playerId ? { player_id: params.playerId } : {}),
      ...(params.zoneId ? { zone_id: params.zoneId } : {}),
      ...(params.serverId ? { server_id: params.serverId } : {}),
      ...(params.promoCode ? { promo_code: params.promoCode } : {}),
    },
  });
}

export async function getRaOrderStatus(orderId: string) {
  return raFetch<{
    transaction_id: number;
    order_id: string;
    status: string;
    needs_review: boolean;
    product: string;
    delivery?: { key?: string; serial?: string; username?: string; password?: string }[];
    note?: string;
    reference?: string;
  }>(`/catalog/orders/${encodeURIComponent(orderId)}`);
}
