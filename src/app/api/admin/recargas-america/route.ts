import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/security/crypto";
import { cacheInvalidate } from "@/lib/redis/store";
import {
  getRaApiKey,
  getRaCatalog,
  getRaWallet,
} from "@/lib/integrations/recargasamerica";

async function ensureRaIntegrationRow() {
  const admin = getSupabaseAdminClient();
  const { data: existing } = await admin
    .from("external_integrations")
    .select("*")
    .ilike("base_url", "%panel.recargasamerica.com%")
    .limit(1)
    .maybeSingle();

  if (existing) return existing;

  const { data: created } = await admin
    .from("external_integrations")
    .insert({
      name: "RecargasAmérica (Catálogo Unificado)",
      kind: "provider",
      base_url: "https://panel.recargasamerica.com/api/v1",
      http_method: "POST",
      is_active: true,
      last_status: "Conectado y listo para sincronizar catálogo",
    })
    .select("*")
    .single();

  return created!;
}

export async function GET() {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureRaIntegrationRow();
    const apiKey = await getRaApiKey(true);
    const admin = getSupabaseAdminClient();

    const { data: approved } = await admin
      .from("external_approved_products")
      .select("*")
      .eq("provider", "recargas_america")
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

export async function POST(req: NextRequest) {
  let adminUserId: string;
  try {
    const ctx = await requireAdminContext("integrations");
    adminUserId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  const integration = await ensureRaIntegrationRow();
  const admin = getSupabaseAdminClient();

  if (typeof body.apiKey === "string" && body.apiKey.trim()) {
    const cleanKey = body.apiKey.trim();
    if (!cleanKey.startsWith("ra_")) {
      return NextResponse.json(
        { error: "La clave de RecargasAmérica debe iniciar con ra_" },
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

  await cacheInvalidate("alv:ra:catalog:v1");
  return NextResponse.json({ ok: true });
}

export async function PUT() {
  try {
    await requireAdminContext("integrations");
    const integration = await ensureRaIntegrationRow();
    const admin = getSupabaseAdminClient();

    const [wallet, products] = await Promise.all([
      getRaWallet(true),
      getRaCatalog(true),
    ]);

    await admin
      .from("external_integrations")
      .update({
        last_status: `Conectado · Saldo $${wallet.balance} ${wallet.currency} · ${products.length} productos`,
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", integration.id);

    return NextResponse.json({ wallet, products });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo consultar RecargasAmérica.",
      },
      { status: 400 }
    );
  }
}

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
        provider: "recargas_america",
        external_product_id: String(body.external_product_id),
        name: String(body.name).slice(0, 120),
        section: String(body.section || "recharge").slice(0, 40),
        provider_price: Number(body.provider_price || 0),
        provider_currency: "USD",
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
