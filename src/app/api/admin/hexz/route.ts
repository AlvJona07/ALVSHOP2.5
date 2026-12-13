import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/security/crypto";
import { cacheInvalidate } from "@/lib/redis/store";
import {
  getHexzApiKey,
  getHexzBalance,
  getHexzLikesOptions,
  parseHexzKey,
  searchHexzCatalog,
} from "@/lib/integrations/hexz";

async function ensureHexzIntegrationRow() {
  const admin = getSupabaseAdminClient();
  const { data: existing } = await admin
    .from("external_integrations")
    .select("*")
    .ilike("base_url", "%distribution.hexzrecargas.com%")
    .limit(1)
    .maybeSingle();

  if (existing) return existing;

  const { data: created } = await admin
    .from("external_integrations")
    .insert({
      name: "Hexz Recargas (Catálogo, EVO y Likes FF)",
      kind: "provider",
      base_url: "https://distribution.hexzrecargas.com/api/v1",
      http_method: "POST",
      is_active: false,
      last_status: "Pendiente de configurar API Key (hxd_live_... o hxd_test_...)",
    })
    .select("*")
    .single();

  return created!;
}

export async function GET() {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureHexzIntegrationRow();
    const apiKey = await getHexzApiKey(true);
    const admin = getSupabaseAdminClient();

    const { data: approved } = await admin
      .from("external_approved_products")
      .select("*")
      .eq("provider", "hexz")
      .order("name");

    let isSandbox = false;
    if (apiKey) {
      try {
        isSandbox = parseHexzKey(apiKey).isSandbox;
      } catch {
        // ignore
      }
    }

    return NextResponse.json({
      integration,
      hasApiKey: Boolean(apiKey),
      isSandbox,
      approvedProducts: approved || [],
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

/**
 * POST: Guardar llave hxd_live_... o hxd_test_... cifrada (AES-256-GCM) y/o habilitar/deshabilitar.
 */
export async function POST(req: NextRequest) {
  let adminUserId: string;
  try {
    const ctx = await requireAdminContext("integrations");
    adminUserId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  const integration = await ensureHexzIntegrationRow();
  const admin = getSupabaseAdminClient();

  if (typeof body.apiKey === "string" && body.apiKey.trim()) {
    const cleanKey = body.apiKey.trim();
    try {
      parseHexzKey(cleanKey);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Formato de llave Hexz inválido." },
        { status: 400 }
      );
    }

    await admin.rpc("svc_upsert_integration_credential", {
      p_integration_id: integration.id,
      p_key_name: "api_key",
      p_secret_cipher: encryptSecret(cleanKey),
      p_admin_id: adminUserId,
    });
  }

  if (typeof body.isActive === "boolean") {
    await admin
      .from("external_integrations")
      .update({
        is_active: body.isActive,
        last_status: body.isActive ? "Habilitada" : "Deshabilitada por administración",
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", integration.id);
  }

  await cacheInvalidate("alv:hexz:");
  return NextResponse.json({ ok: true });
}

/**
 * PUT: Consulta saldo, opciones de Likes FF y catálogo filtrado de Hexz (9,600+ productos).
 */
export async function PUT(req: NextRequest) {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureHexzIntegrationRow();
    const admin = getSupabaseAdminClient();

    let filters: {
      q?: string;
      family?: string;
      region?: string;
      section?: string;
      limit?: number;
      cursor?: string;
    } = {};
    try {
      filters = (await req.json()) || {};
    } catch {
      filters = {};
    }

    const [balance, catalog, likesOptions] = await Promise.all([
      getHexzBalance(true),
      searchHexzCatalog(
        {
          q: filters.q,
          family: filters.family,
          region: filters.region,
          section: filters.section,
          limit: filters.limit || 80,
          cursor: filters.cursor,
        },
        true
      ),
      getHexzLikesOptions(true).catch(() => null),
    ]);

    const total = catalog.pagination?.total ?? catalog.items.length;

    await admin
      .from("external_integrations")
      .update({
        last_status: `Conectado · Saldo $${balance.available_balance} ${balance.currency} · ${total} productos`,
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", integration.id);

    return NextResponse.json({
      balance,
      items: catalog.items || [],
      pagination: catalog.pagination || null,
      likesOptions,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo conectar con Hexz Recargas. Verifica tu llave hxd_...",
      },
      { status: 400 }
    );
  }
}

/**
 * PATCH: Aprobar o desaprobar un producto de Hexz para pasarlo a 5.5 Catálogo.
 * Guarda target_schema, target_fields, requires_target, region, accepts_gift_message, etc.
 */
export async function PATCH(req: NextRequest) {
  try {
    await requireAdminContext("integrations");
    const body = await req.json();
    const admin = getSupabaseAdminClient();

    if (!body.external_product_id || !body.name) {
      return NextResponse.json({ error: "Producto inválido." }, { status: 400 });
    }

    const { error } = await admin.from("external_approved_products").upsert(
      {
        provider: "hexz",
        external_product_id: String(body.external_product_id),
        name: String(body.name).slice(0, 120),
        section: String(body.section || "recharge").slice(0, 40),
        provider_price: Number(body.provider_price || 0),
        provider_currency: String(body.provider_currency || "USD").slice(0, 8),
        meta: body.meta && typeof body.meta === "object" ? body.meta : {},
        is_approved: Boolean(body.is_approved),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider,external_product_id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
