import { cacheGet, cacheSet } from "@/lib/redis/store";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";

const RELS_BASE_URL = "https://app.relsstore.pe/api/v1";

export interface RelsRegionStock {
  region: string;
  nombre: string;
  estado: "alto" | "medio" | "pocas_unidades" | "agotado" | "pausado" | "sin_dato";
  diamantes: number | null;
  alcanza: {
    pases: number;
    cajas: number;
    fragmentos: number;
  } | null;
}

export interface RelsStockData {
  vivo: boolean;
  actualizado: string;
  regiones: RelsRegionStock[];
}

export interface RelsProduct {
  id: string;
  juego: string;
  juegoSlug: string;
  seccion: string;
  nombre: string;
  precio: number;
  moneda: string;
  campos: { nombre: string; etiqueta: string }[];
  nivelMinimoCuenta: number | null;
  porCantidad: {
    minimo: number;
    maximo: number;
    precioUnidad: number;
  } | null;
  regiones?: string[];
  unaVezPorCuenta?: boolean;
}

/**
 * Obtiene la llave privada de Rels Store desde private.api_provider_credentials
 * (cifrada AES-256-GCM) o desde .env.local, respetando si la integración está habilitada.
 */
export async function getRelsApiKey(ignoreActiveFlag = false): Promise<string | null> {
  if (!ignoreActiveFlag) {
    const cachedKey = await cacheGet<string>("alv:rels:apikey:v1");
    if (cachedKey) return cachedKey === "__NONE__" ? null : cachedKey;
  }

  try {
    const admin = getSupabaseAdminClient();
    const { data: integration } = await admin
      .from("external_integrations")
      .select("id, is_active")
      .ilike("base_url", "%app.relsstore.pe%")
      .limit(1)
      .maybeSingle();

    if (integration && !integration.is_active && !ignoreActiveFlag) {
      await cacheSet("alv:rels:apikey:v1", "__NONE__", 120);
      return null;
    }

    if (integration) {
      const { data: creds } = await admin.rpc("svc_get_integration_credentials", {
        p_integration_id: integration.id,
      });
      const keyRow = creds?.find((c) => c.key_name === "api_key");
      if (keyRow) {
        const plain = decryptSecret(keyRow.secret_cipher);
        if (!ignoreActiveFlag) await cacheSet("alv:rels:apikey:v1", plain, 120);
        return plain;
      }
    }
  } catch {
    // fallback to env
  }

  const envKey = process.env.RELS_STORE_API_KEY?.trim() || null;
  if (!ignoreActiveFlag) {
    await cacheSet("alv:rels:apikey:v1", envKey || "__NONE__", 120);
  }
  return envKey;
}

async function relsFetch<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown>; ignoreActiveFlag?: boolean } = {}
): Promise<T> {
  const apiKey = await getRelsApiKey(Boolean(options.ignoreActiveFlag));
  if (!apiKey) {
    throw new Error("RELS_API_KEY_NOT_CONFIGURED");
  }

  const res = await fetch(`${RELS_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: "manual",
  });

  const json = (await res.json()) as {
    success: boolean;
    data?: T;
    code?: string;
    error?: string;
  };

  if (!res.ok || !json.success || !json.data) {
    throw new Error(json.error || json.code || `HTTP_${res.status}`);
  }
  return json.data;
}

/**
 * Consulta saldo de la billetera en Rels Store — GET /saldo.
 */
export async function getRelsBalance(ignoreActiveFlag = false) {
  return relsFetch<{
    saldo: number;
    moneda: string;
    pais: string;
    nivel: string;
  }>("/saldo", { ignoreActiveFlag });
}

/**
 * Stock en vivo (pases, cajas y fragmentos) — GET /stock.
 * Cacheado en servidor por 20 segundos (regla: consultar cada 15-30s máx).
 */
export async function getRelsLiveStock(ignoreActiveFlag = false): Promise<RelsStockData> {
  const cacheKey = "alv:rels:stock:v1";
  if (!ignoreActiveFlag) {
    const cached = await cacheGet<RelsStockData>(cacheKey);
    if (cached) return cached;
  }

  const data = await relsFetch<RelsStockData>("/stock", { ignoreActiveFlag });
  await cacheSet(cacheKey, data, 20);
  return data;
}

const ALLOWED_GIFT_SECTIONS = new Set([
  "cajas",
  "fragmentos",
  "pases",
  "niveles",
  "regalos",
]);

/**
 * Lista únicamente productos de Free Fire correspondientes a cajas, pases y fragmentos.
 * Cacheado por 30 minutos en el servidor.
 */
export async function getRelsFreeFireGiftProducts(bypassCache = false): Promise<{
  moneda: string;
  pais: string;
  nivel: string;
  productos: RelsProduct[];
}> {
  const cacheKey = "alv:rels:ff_gifts:v1";
  if (!bypassCache) {
    const cached = await cacheGet<{
      moneda: string;
      pais: string;
      nivel: string;
      productos: RelsProduct[];
    }>(cacheKey);
    if (cached) return cached;
  }

  const data = await relsFetch<{
    moneda: string;
    pais: string;
    nivel: string;
    productos: RelsProduct[];
  }>("/productos?juego=free-fire", { ignoreActiveFlag: bypassCache });

  const filtered = data.productos.filter((p) => {
    const sec = (p.seccion || "").toLowerCase();
    const name = (p.nombre || "").toLowerCase();
    if (ALLOWED_GIFT_SECTIONS.has(sec)) return true;
    return (
      name.includes("pase") ||
      name.includes("caja") ||
      name.includes("fragmento")
    );
  });

  const result = {
    moneda: data.moneda,
    pais: data.pais,
    nivel: data.nivel,
    productos: filtered,
  };

  await cacheSet(cacheKey, result, 1800);
  return result;
}

/**
 * Verifica ID de jugador antes de cobrar — POST /verificar.
 * En pases, fragmentos y cajas valida Región Sur (SAC) / Latam Norte (US) y nivel >= 15.
 */
export async function verifyRelsPlayerId(productoId: string, idJugador: string) {
  return relsFetch<{
    verificable: boolean;
    valido: boolean;
    nombre: string | null;
    region: string | null;
    regionNombre: string | null;
    nivel: number | null;
    sePuedeEnviar: boolean;
    foto: string | null;
    likes: number | null;
  }>("/verificar", {
    method: "POST",
    body: { productoId, idJugador },
  });
}

/**
 * Envía un pedido de cajas, pases o fragmentos — POST /pedidos.
 * Sanitiza mensajeRegalo (solo letras, números y espacios, máx 90 chars).
 */
export async function createRelsGiftOrder(params: {
  productoId: string;
  idJugador: string;
  cantidad?: number;
  referencia: string;
  precioEsperado?: number;
  mensajeRegalo?: string;
  prueba?: boolean;
}) {
  const cleanMsg = params.mensajeRegalo
    ? params.mensajeRegalo
        .replace(/[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ ]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 90)
    : undefined;

  return relsFetch<{
    duplicado: boolean;
    saldo: number;
    pedido: {
      codigo: string;
      referencia: string;
      estado: string;
      producto: string;
      precio: number;
      moneda: string;
      jugador: string | null;
    };
  }>("/pedidos", {
    method: "POST",
    body: {
      productoId: params.productoId,
      idJugador: params.idJugador,
      ...(params.cantidad ? { cantidad: params.cantidad } : {}),
      referencia: params.referencia,
      ...(params.precioEsperado !== undefined
        ? { precioEsperado: params.precioEsperado }
        : {}),
      ...(cleanMsg ? { mensajeRegalo: cleanMsg } : {}),
      ...(params.prueba ? { prueba: true } : {}),
    },
  });
}

/**
 * Consulta el estado actual de un pedido en Rels Store — GET /pedidos/{codigo}.
 */
export async function getRelsOrderStatus(codigo: string) {
  return relsFetch<{
    pedido: {
      codigo: string;
      referencia: string | null;
      estado: string;
      producto: string;
      juego?: string;
      precio?: number;
      moneda?: string;
      jugador?: string | null;
      motivo?: string | null;
      creado?: string | null;
      entregado?: string | null;
      devuelto?: string | null;
      correoLleno?: boolean | null;
    };
  }>(`/pedidos/${encodeURIComponent(codigo)}`);
}
