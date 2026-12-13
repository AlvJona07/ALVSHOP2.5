import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/security/crypto";
import { cacheInvalidate } from "@/lib/redis/store";
import {
  getRelsApiKey,
  getRelsBalance,
  getRelsFreeFireGiftProducts,
  getRelsLiveStock,
} from "@/lib/integrations/relsstore";

async function ensureRelsIntegrationRow() {
  const admin = getSupabaseAdminClient();
  const { data: existing } = await admin
    .from("external_integrations")
    .select("*")
    .ilike("base_url", "%app.relsstore.pe%")
    .limit(1)
    .maybeSingle();

  if (existing) return existing;

  const { data: created } = await admin
    .from("external_integrations")
    .insert({
      name: "Rels Store (Cajas, Pases y Fragmentos FF)",
      kind: "provider",
      base_url: "https://app.relsstore.pe/api/v1",
      http_method: "POST",
      is_active: false,
      last_status: "Pendiente de configurar API Key (rels_...)",
    })
    .select("*")
    .single();

  return created!;
}

export async function GET() {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureRelsIntegrationRow();
    const apiKey = await getRelsApiKey(true);
    const admin = getSupabaseAdminClient();

    const { data: approved } = await admin
      .from("external_approved_products")
      .select("*")
      .eq("provider", "rels_store")
      .order("name");

    return NextResponse.json({
      integration,
      hasApiKey: Boolean(apiKey),
      approvedProducts: approved || [],
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

/**
 * POST: Guardar llave rels_... cifrada (AES-256-GCM) y/o habilitar/deshabilitar Rels Store.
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
  const integration = await ensureRelsIntegrationRow();
  const admin = getSupabaseAdminClient();

  if (typeof body.apiKey === "string" && body.apiKey.trim()) {
    const cleanKey = body.apiKey.trim();
    if (!cleanKey.startsWith("rels_")) {
      return NextResponse.json(
        { error: "La llave de Rels Store debe iniciar con el prefijo rels_" },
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

  await cacheInvalidate("alv:rels:stock:v1", "alv:rels:ff_gifts:v1", "alv:rels:apikey:v1");
  return NextResponse.json({ ok: true });
}

/**
 * PUT: Sincronizar en vivo saldo, stock por región y productos de cajas, pases y fragmentos.
 */
export async function PUT() {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureRelsIntegrationRow();
    const admin = getSupabaseAdminClient();

    const [balance, stock, catalog] = await Promise.all([
      getRelsBalance(true),
      getRelsLiveStock(true),
      getRelsFreeFireGiftProducts(true),
    ]);

    await admin
      .from("external_integrations")
      .update({
        last_status: `Conectado · Saldo ${balance.saldo} ${balance.moneda} · ${catalog.productos.length} productos FF`,
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", integration.id);

    return NextResponse.json({
      balance,
      stock,
      productos: catalog.productos,
      moneda: catalog.moneda,
      nivel: catalog.nivel,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo conectar con Rels Store. Verifica tu llave rels_...",
      },
      { status: 400 }
    );
  }
}

/**
 * PATCH: Aprobar o desaprobar un producto de Rels Store para que aparezca en el Catálogo Admin.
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
        provider: "rels_store",
        external_product_id: String(body.external_product_id),
        name: String(body.name).slice(0, 120),
        section: String(body.section || "regalos").slice(0, 40),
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
