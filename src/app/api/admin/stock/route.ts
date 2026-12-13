import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { cacheInvalidate } from "@/lib/redis/store";

export async function GET(req: NextRequest) {
  let supabase;
  let userId: string;
  try {
    const ctx = await requireAdminContext("stock");
    supabase = ctx.supabase;
    userId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const revealId = req.nextUrl.searchParams.get("revealId");
  if (revealId) {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc("svc_get_stock_secret", {
      p_item_id: revealId,
      p_admin_id: userId,
    });
    const row = data?.[0];
    if (error || !row) {
      return NextResponse.json({ error: "No encontrado." }, { status: 404 });
    }
    return NextResponse.json({
      secret: {
        login: row.account_login,
        password: decryptSecret(row.secret_cipher),
        pin: row.pin_cipher ? decryptSecret(row.pin_cipher) : null,
      },
    });
  }

  const batchId = req.nextUrl.searchParams.get("batchId");
  if (batchId) {
    const status = req.nextUrl.searchParams.get("status") as
      | "available"
      | "assigned"
      | "warranty"
      | "expired"
      | null;
    const { data } = await supabase.rpc("admin_list_stock_items", {
      p_batch_id: batchId,
      p_status: status || undefined,
      p_limit: 100,
      p_offset: 0,
    });
    return NextResponse.json({ items: data || [] });
  }

  const { data } = await supabase.rpc("admin_list_stock_batches");
  return NextResponse.json({ batches: data || [] });
}

export async function POST(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("stock"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();

  if (body.action === "upsert_batch") {
    const { data, error } = await supabase.rpc("admin_upsert_stock_batch", {
      p_id: body.id || null,
      p_name: sanitizePlainText(body.name, 80),
      p_service: sanitizePlainText(body.service, 60),
      p_description: body.description ? sanitizePlainText(body.description, 500) : "",
      p_is_active: body.is_active !== false,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ batchId: data });
  }

  if (body.action === "add_items") {
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const encryptedItems = rawItems.map((it: Record<string, unknown>) => ({
      account_login: sanitizePlainText(String(it.account_login || ""), 200),
      secret_cipher: encryptSecret(String(it.password || "")),
      profile_name: it.profile_name ? sanitizePlainText(String(it.profile_name), 60) : "",
      pin_cipher: it.pin ? encryptSecret(String(it.pin)) : "",
      expires_on: it.expires_on ? String(it.expires_on) : "",
      notes: it.notes ? sanitizePlainText(String(it.notes), 300) : "",
    }));

    const { data, error } = await supabase.rpc("admin_add_stock_items", {
      p_batch_id: body.batchId,
      p_items: encryptedItems,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ added: data });
  }

  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("stock");
    const { itemId, status } = await req.json();
    const { error } = await supabase.rpc("admin_set_stock_item_status", {
      p_item_id: itemId,
      p_status: status,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("stock");
    const itemId = req.nextUrl.searchParams.get("itemId");
    if (itemId) {
      await supabase.rpc("admin_delete_stock_item", { p_item_id: itemId });
      await cacheInvalidate("alv:catalog:base:v1");
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
