import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";
import { CUSTOMER_RANKS, type CustomerRank } from "@/lib/constants";
import { ALLOWED_FONT_NAMES } from "@/lib/fonts";

function formatUpTo6Decimals(val: unknown): string {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return "0.00";
  const trimmed = num.toFixed(6).replace(/0+$/, "");
  const [intPart, decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(2, "0")}`;
}

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("catalog");
    const admin = getSupabaseAdminClient();

    const [itemsRes, pricesRes, fieldsRes, batchesRes, approvedRes] = await Promise.all([
      admin.from("catalog_items").select("*").order("sort_order"),
      admin.from("catalog_prices").select("*"),
      admin.from("catalog_custom_fields").select("*").order("sort_order"),
      supabase.rpc("admin_list_stock_batches"),
      admin
        .from("external_approved_products")
        .select("*")
        .eq("is_approved", true)
        .order("name"),
    ]);

    const itemIds = (itemsRes.data || []).map((i) => i.id);
    const { data: costsData } = itemIds.length
      ? await supabase.rpc("admin_get_item_costs", { p_item_ids: itemIds })
      : { data: [] };

    const costMap = new Map(
      (costsData || []).map((c) => [c.item_id, formatUpTo6Decimals(c.cost_usd)])
    );
    const priceMap = new Map<string, Record<string, string>>();
    for (const p of pricesRes.data || []) {
      const entry = priceMap.get(p.item_id) || {};
      entry[p.rank] = formatUpTo6Decimals(p.price_usd);
      priceMap.set(p.item_id, entry);
    }

    const fieldMap = new Map<string, unknown[]>();
    for (const f of fieldsRes.data || []) {
      const list = fieldMap.get(f.item_id) || [];
      list.push(f);
      fieldMap.set(f.item_id, list);
    }

    const items = (itemsRes.data || []).map((it) => ({
      ...it,
      prices: priceMap.get(it.id) || {},
      cost_usd: costMap.get(it.id) || "0.00",
      custom_fields: fieldMap.get(it.id) || [],
    }));

    return NextResponse.json({
      items,
      batches: batchesRes.data || [],
      approvedApiProducts: approvedRes.data || [],
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

async function saveCatalogNode(req: NextRequest, isUpdate: boolean) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("catalog"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  if (body.imageUrl && !isSafeHttpUrl(body.imageUrl)) {
    return NextResponse.json({ error: "URL de imagen no permitida." }, { status: 400 });
  }

  const isSellable =
    !Boolean(body.hasChildren) && (body.level === "product" || body.level === "subproduct");
  const defaultPushTitle = "¡Tu compra de {producto} está lista!";
  const defaultPushBody = "Pedido {pedido}: {producto} fue procesado con éxito en ALV SHOP.";
  const pushTrigger =
    body.pushTrigger === "paid" || body.pushTrigger === "both" ? body.pushTrigger : "completed";

  const minQty = Math.max(1, Math.min(10000, Math.floor(Number(body.minQuantity || 1)) || 1));
  const maxQty = Math.max(
    minQty,
    Math.min(10000, Math.floor(Number(body.maxQuantity || minQty)) || minQty)
  );
  const cleanFont =
    body.fontFamily && ALLOWED_FONT_NAMES.has(String(body.fontFamily).trim())
      ? String(body.fontFamily).trim()
      : null;

  const cleanChipStyle =
    body.chipStyle && typeof body.chipStyle === "object"
      ? {
          ...(body.chipStyle.label
            ? { label: sanitizePlainText(String(body.chipStyle.label), 40) }
            : {}),
          ...(body.chipStyle.icon ? { icon: String(body.chipStyle.icon).slice(0, 6) } : {}),
          ...(/^#[0-9A-Fa-f]{6}$/.test(body.chipStyle.bg || "")
            ? { bg: body.chipStyle.bg }
            : {}),
          ...(/^#[0-9A-Fa-f]{6}$/.test(body.chipStyle.text || "")
            ? { text: body.chipStyle.text }
            : {}),
          ...(/^#[0-9A-Fa-f]{6}$/.test(body.chipStyle.border || "")
            ? { border: body.chipStyle.border }
            : {}),
        }
      : {};

  const payload = {
    parent_id: body.parentId || null,
    level: body.level,
    name: sanitizePlainText(body.name, 120),
    slug: String(body.slug || "").toLowerCase().replace(/[^a-z0-9-]/g, ""),
    description: body.description ? sanitizePlainText(body.description, 2000) : null,
    image_url: body.imageUrl || null,
    has_children: Boolean(body.hasChildren),
    stock_batch_id: !body.hasChildren && body.stockBatchId ? body.stockBatchId : null,
    external_provider: !body.hasChildren && body.externalProvider ? String(body.externalProvider) : null,
    external_product_id: !body.hasChildren && body.externalProductId ? String(body.externalProductId) : null,
    external_meta: !body.hasChildren && body.externalMeta && typeof body.externalMeta === "object" ? body.externalMeta : {},
    is_active: body.isActive !== false,
    is_featured: Boolean(body.isFeatured),
    min_quantity: isSellable ? minQty : 1,
    max_quantity: isSellable ? maxQty : 1,
    font_family: cleanFont,
    chip_style: cleanChipStyle,
    push_enabled: isSellable ? body.pushEnabled !== false : false,
    push_trigger: pushTrigger,
    push_title: isSellable
      ? sanitizePlainText(String(body.pushTitle || defaultPushTitle), 140) || defaultPushTitle
      : null,
    push_body: isSellable
      ? sanitizePlainText(String(body.pushBody || defaultPushBody), 320) || defaultPushBody
      : null,
  };

  let itemId = body.id as string | undefined;
  if (isUpdate && itemId) {
    const { error } = await supabase.from("catalog_items").update(payload as never).eq("id", itemId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  } else {
    const { data, error } = await supabase
      .from("catalog_items")
      .insert(payload as never)
      .select("id")
      .single();
    if (error || !data) {
      return NextResponse.json({ error: error?.message || "Error al crear" }, { status: 400 });
    }
    itemId = data.id;
  }

  if (!payload.has_children && itemId) {
    if (body.prices) {
      const priceRows = CUSTOMER_RANKS.map((r) => ({
        item_id: itemId!,
        rank: r.value as CustomerRank,
        price_usd: Number(Math.max(0, Number(body.prices[r.value] || 0)).toFixed(6)),
      }));
      await supabase.from("catalog_prices").upsert(priceRows);
    }

    if (body.costUsd !== undefined) {
      await supabase.rpc("admin_set_item_cost", {
        p_item_id: itemId,
        p_cost: Number(Math.max(0, Number(body.costUsd || 0)).toFixed(6)),
      });
    }

    await supabase.from("catalog_custom_fields").delete().eq("item_id", itemId);
    if (Array.isArray(body.customFields) && body.customFields.length > 0) {
      const fieldRows = body.customFields.map((f: Record<string, unknown>, idx: number) => ({
        item_id: itemId!,
        label: sanitizePlainText(String(f.label || "Campo"), 60),
        field_key:
          String(f.field_key || `field_${idx}`)
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, "")
            .slice(0, 40) || `field_${idx}`,
        field_type: (f.field_type as "email" | "password" | "player_id" | "text" | "custom") || "custom",
        validation:
          (f.validation as "numbers" | "letters" | "alphanumeric" | "email" | "any") || "any",
        is_required: f.is_required !== false,
        max_length: Math.min(100, Math.max(1, Number(f.max_length || 100))),
        placeholder: f.placeholder ? sanitizePlainText(String(f.placeholder), 80) : null,
        use_player_validator: Boolean(f.use_player_validator),
        sort_order: idx,
      }));
      await supabase.from("catalog_custom_fields").insert(fieldRows);
    }
  }

  await cacheInvalidate("alv:catalog:base:v1");
  return NextResponse.json({ id: itemId });
}

export async function POST(req: NextRequest) {
  return saveCatalogNode(req, false);
}

export async function PATCH(req: NextRequest) {
  return saveCatalogNode(req, true);
}

// Cambio rápido de visibilidad (elemento individual o todo el catálogo)
export async function PUT(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("catalog");
    const body = await req.json();
    const isActive = Boolean(body.isActive);

    if (body.scope === "all") {
      const { error } = await supabase
        .from("catalog_items")
        .update({ is_active: isActive })
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else if (body.id) {
      const { error } = await supabase
        .from("catalog_items")
        .update({ is_active: isActive })
        .eq("id", body.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
    }

    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("catalog");
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });

    const { error } = await supabase.from("catalog_items").delete().eq("id", id);
    if (error) {
      return NextResponse.json(
        { error: "No se puede eliminar un contenedor con elementos hijos activos." },
        { status: 400 }
      );
    }
    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
