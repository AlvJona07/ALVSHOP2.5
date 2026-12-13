import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { sanitizePlainText } from "@/lib/security/sanitize";
import {
  assertSafeExternalUrl,
  buildSafeStructuredPayload,
  safeExternalFetch,
} from "@/lib/security/ssrf";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("integrations");
    const [intRes, botRes] = await Promise.all([
      supabase.from("external_integrations").select("*").order("created_at", { ascending: false }),
      supabase.rpc("admin_binance_bot_stats", { p_limit: 25 }),
    ]);

    const botObj = (botRes.data as Record<string, unknown>) || {};
    return NextResponse.json({
      integrations: intRes.data || [],
      binanceBot: {
        ...botObj,
        configured: Boolean(process.env.BINANCE_API_KEY && process.env.BINANCE_SECRET_KEY),
        proxyConfigured: Boolean(process.env.STATIC_PROXY_URL),
      },
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  let supabase;
  let adminUserId: string;
  try {
    const ctx = await requireAdminContext("integrations");
    supabase = ctx.supabase;
    adminUserId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();

  // Protección Anti-SSRF activa con resolución DNS antes de guardar la URL
  try {
    await assertSafeExternalUrl(String(body.base_url || ""));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "URL bloqueada por Anti-SSRF." },
      { status: 400 }
    );
  }

  const { data: created, error } = await supabase
    .from("external_integrations")
    .insert({
      name: sanitizePlainText(body.name, 80),
      kind: body.kind === "player_validator" ? "player_validator" : "provider",
      base_url: String(body.base_url).trim(),
      http_method: ["GET", "POST", "PUT", "PATCH"].includes(body.http_method)
        ? body.http_method
        : "POST",
      body_template: body.body_template && typeof body.body_template === "object"
        ? body.body_template
        : {},
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !created) {
    return NextResponse.json({ error: "No se pudo guardar la integración." }, { status: 400 });
  }

  if (body.apiKey && String(body.apiKey).trim()) {
    const admin = getSupabaseAdminClient();
    await admin.rpc("svc_upsert_integration_credential", {
      p_integration_id: created.id,
      p_key_name: "api_key",
      p_secret_cipher: encryptSecret(String(body.apiKey).trim()),
      p_admin_id: adminUserId,
    });
  }

  return NextResponse.json({ id: created.id });
}

export async function PUT(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("integrations");
    const { integrationId, sampleVars } = await req.json();

    const { data: integration } = await supabase
      .from("external_integrations")
      .select("*")
      .eq("id", integrationId)
      .maybeSingle();

    if (!integration || !integration.base_url) {
      return NextResponse.json({ error: "Integración no encontrada." }, { status: 404 });
    }

    const admin = getSupabaseAdminClient();
    const { data: creds } = await admin.rpc("svc_get_integration_credentials", {
      p_integration_id: integration.id,
    });
    const apiKeyRow = creds?.find((c) => c.key_name === "api_key");
    const token = apiKeyRow ? decryptSecret(apiKeyRow.secret_cipher) : null;

    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    let bodyStr: string | undefined;
    if (integration.http_method !== "GET") {
      headers["Content-Type"] = "application/json";
      bodyStr = JSON.stringify(
        buildSafeStructuredPayload(integration.body_template, sampleVars || {})
      );
    }

    const res = await safeExternalFetch(integration.base_url, {
      method: integration.http_method,
      headers,
      body: bodyStr,
      timeoutMs: 6000,
    });

    await supabase
      .from("external_integrations")
      .update({
        last_status: `HTTP ${res.status}`,
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", integration.id);

    return NextResponse.json({ status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fallo al probar proveedor" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("integrations");
    const id = req.nextUrl.searchParams.get("id");
    if (id) await supabase.from("external_integrations").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
