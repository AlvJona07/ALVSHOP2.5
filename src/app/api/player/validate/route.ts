import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheGet, cacheSet, checkRateLimit } from "@/lib/redis/store";
import { getClientIp } from "@/lib/security/csrf";
import { decryptSecret } from "@/lib/security/crypto";
import {
  buildSafeStructuredPayload,
  cleanDynamicVar,
  safeExternalFetch,
} from "@/lib/security/ssrf";
import { getRaApiKey, getRaCatalog, validateRaAccount } from "@/lib/integrations/recargasamerica";
import {
  getRelsApiKey,
  getRelsFreeFireGiftProducts,
  verifyRelsPlayerId,
} from "@/lib/integrations/relsstore";
import { getHexzApiKey, validateHexzPlayer } from "@/lib/integrations/hexz";

interface CachedPlayerInfo {
  nickname: string;
  region?: string | null;
  regionNombre?: string | null;
  level?: number | null;
  likes?: number | null;
  foto?: string | null;
  sePuedeEnviar?: boolean;
  verificable?: boolean;
  source?: "rels_store" | "hexz" | "custom" | "recargas_america";
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const { user } = await getAuthenticatedContext();

  // Nivel 2 Flexible: 60 req/min por sesión autenticada o IP (Sección 6.7.1)
  const rl = await checkRateLimit("player_validator", user?.id || ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Límite de consultas por minuto alcanzado. Espera unos segundos." },
      { status: 429 }
    );
  }

  const rawUid = cleanDynamicVar(req.nextUrl.searchParams.get("uid") || "");
  const providerHint = cleanDynamicVar(req.nextUrl.searchParams.get("provider") || "").toLowerCase();
  const requestedProductId = cleanDynamicVar(req.nextUrl.searchParams.get("productoId") || "");
  const requestedRegion = cleanDynamicVar(req.nextUrl.searchParams.get("region") || "").toUpperCase();

  // 0. Validador directo de Hexz Recargas (soporta Free Fire, Roblox @usuario, Mobile Legends, etc.)
  if (providerHint === "hexz" && requestedProductId && rawUid.length >= 3) {
    const hexzCacheKey = `alv:player:hexz:${requestedProductId}:${rawUid.toLowerCase()}`;
    const hexzCached = await cacheGet<CachedPlayerInfo>(hexzCacheKey);
    if (hexzCached) {
      return NextResponse.json({ ...hexzCached, cached: true });
    }
    try {
      const hexzKey = await getHexzApiKey();
      if (hexzKey) {
        const res = await validateHexzPlayer(requestedProductId, { player_id: rawUid });
        if (res.status === "valid" && (res.player?.name || res.player?.username)) {
          const info: CachedPlayerInfo = {
            nickname: String(res.player.name || res.player.username),
            region: res.player.region ?? null,
            regionNombre: res.region_product_region || res.player.region || null,
            level: res.player.level ?? null,
            likes: null,
            foto: res.player.avatar_url ?? null,
            sePuedeEnviar: res.region_in_stock !== false,
            verificable: true,
            source: "hexz",
          };
          await cacheSet(hexzCacheKey, info, 1200);
          return NextResponse.json(info);
        }
        if (res.status === "invalid") {
          const msg =
            res.reason === "wrong_region"
              ? `Región incompatible (${res.player?.region || "otra"}). Regiones aceptadas: ${(res.expected_regions || []).join(", ")}.`
              : res.reason === "invalid_format"
              ? "Formato de ID/usuario inválido para este producto."
              : "Cuenta de jugador no encontrada. Verifica los datos.";
          return NextResponse.json({ error: msg }, { status: 422 });
        }
      }
    } catch {
      // Si Hexz no responde, continuar a validadores de Free Fire si es numérico
    }
  }

  const uid = rawUid.replace(/[^0-9]/g, "");
  if (uid.length < 5 || uid.length > 18) {
    return NextResponse.json({ error: "Formato de UID inválido." }, { status: 400 });
  }

  const cacheKey = `alv:player:v2:${requestedProductId || "ff"}:${uid}`;
  const cached = await cacheGet<CachedPlayerInfo>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  // 1. Validador Principal de Free Fire: Rels Store (POST /verificar)
  // Devuelve nombre, región real, nivel, foto, likes y sePuedeEnviar
  try {
    const relsKey = await getRelsApiKey();
    if (relsKey) {
      let productoId = requestedProductId;
      if (!productoId) {
        const catalog = await getRelsFreeFireGiftProducts();
        const giftProduct =
          catalog.productos.find((p) => p.seccion === "fragmentos") || catalog.productos[0];
        productoId = giftProduct?.id || "";
      }

      if (productoId) {
        const verified = await verifyRelsPlayerId(productoId, uid);
        if (verified.verificable === false) {
          return NextResponse.json(
            { error: "Este juego no se puede verificar automáticamente. Revisa bien tu ID." },
            { status: 422 }
          );
        }
        if (verified.valido && verified.nombre) {
          const info: CachedPlayerInfo = {
            nickname: verified.nombre,
            region: verified.region,
            regionNombre: verified.regionNombre,
            level: verified.nivel,
            likes: verified.likes,
            foto: verified.foto,
            sePuedeEnviar: verified.sePuedeEnviar,
            verificable: verified.verificable,
            source: "rels_store",
          };
          await cacheSet(cacheKey, info, 1200);
          return NextResponse.json(info);
        }
        if (verified.valido === false) {
          return NextResponse.json(
            { error: "ID de jugador no encontrado en Free Fire. Verifica los dígitos." },
            { status: 404 }
          );
        }
      }
    }
  } catch {
    // Si Rels Store falla temporalmente, continuar a respaldos
  }

  const admin = getSupabaseAdminClient();
  const { data: customValidator } = await admin
    .from("external_integrations")
    .select("*")
    .eq("kind", "player_validator")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  try {
    if (customValidator?.base_url) {
      const { data: creds } = await admin.rpc("svc_get_integration_credentials", {
        p_integration_id: customValidator.id,
      });
      const apiKeyRow = creds?.find((c) => c.key_name === "api_key");
      const token = apiKeyRow ? decryptSecret(apiKeyRow.secret_cipher) : null;

      const headers: Record<string, string> = { Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      let targetUrl = customValidator.base_url;
      let bodyStr: string | undefined;

      if (customValidator.http_method === "GET") {
        const u = new URL(targetUrl);
        u.searchParams.set("uid", uid);
        if (requestedRegion) u.searchParams.set("region", requestedRegion);
        targetUrl = u.toString();
      } else {
        headers["Content-Type"] = "application/json";
        const safeObj = buildSafeStructuredPayload(customValidator.body_template, {
          player_id: uid,
          uid,
          region: requestedRegion,
        });
        bodyStr = JSON.stringify(safeObj);
      }

      const res = await safeExternalFetch(targetUrl, {
        method: customValidator.http_method,
        headers,
        body: bodyStr,
        timeoutMs: 5000,
      });

      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        const nickname = String(
          json.nickname ||
            (json.basicInfo as Record<string, unknown> | undefined)?.nickname ||
            (json.data as Record<string, unknown> | undefined)?.nickname ||
            ""
        ).trim();

        if (nickname) {
          const info: CachedPlayerInfo = {
            nickname,
            region: requestedRegion || null,
            level:
              Number(
                json.level ||
                  (json.basicInfo as Record<string, unknown> | undefined)?.level ||
                  0
              ) || null,
            likes:
              Number(
                json.likes ||
                  (json.basicInfo as Record<string, unknown> | undefined)?.liked ||
                  0
              ) || null,
            source: "custom",
          };
          await cacheSet(cacheKey, info, 1200);
          return NextResponse.json(info);
        }
      }
    }
  } catch {
    // Continúa sin exponer errores internos del proveedor
  }

  // Respaldo secundario con RecargasAmérica (/catalog/validate) sin inventar región
  try {
    const raKey = await getRaApiKey();
    if (raKey) {
      const raProducts = await getRaCatalog();
      const ffRecharge = raProducts.find(
        (p) =>
          p.type === "recharge" &&
          (p.name.toLowerCase().includes("free fire") ||
            (p.categories || []).some((c) => c.slug === "free-fire"))
      );
      if (ffRecharge) {
        const check = await validateRaAccount(ffRecharge.id, uid);
        if (check.supported && check.status && check.account_name) {
          const info: CachedPlayerInfo = {
            nickname: check.account_name,
            region: null,
            source: "recargas_america",
          };
          await cacheSet(cacheKey, info, 1200);
          return NextResponse.json(info);
        }
        if (check.supported && check.status === false && check.message) {
          return NextResponse.json({ error: check.message }, { status: 422 });
        }
      }
    }
  } catch {
    // ignore fallback error
  }

  return NextResponse.json(
    {
      error: "Validador externo sin coincidencia directa. Puedes continuar si tu UID es correcto.",
    },
    { status: 404 }
  );
}
