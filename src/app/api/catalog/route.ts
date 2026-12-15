import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cacheGet, cacheSet } from "@/lib/redis/store";

interface BaseCatalogRow {
  id: string;
  parent_id: string | null;
  level: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  has_children: boolean;
  stock_batch_id: string | null;
  is_featured: boolean;
  sort_order: number;
  catalog_custom_fields: unknown[];
}

export async function GET(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const includeTree = req.nextUrl.searchParams.get("tree") === "1";

  let baseItems = await cacheGet<BaseCatalogRow[]>("alv:catalog:base:v1");

  if (!baseItems) {
    const { data } = await supabase
      .from("catalog_items")
      .select("*, catalog_custom_fields(*)")
      .eq("is_active", true)
      .order("sort_order");
    baseItems = (data ?? []) as unknown as BaseCatalogRow[];
    await cacheSet("alv:catalog:base:v1", baseItems, 120);
  }

  const activeSet = new Set(baseItems.map((i) => i.id));
  const byId = new Map(baseItems.map((i) => [i.id, i]));

  function isPathVisible(item: BaseCatalogRow): boolean {
    const visited = new Set<string>();
    let cur: BaseCatalogRow | undefined = item;
    while (cur) {
      if (visited.has(cur.id)) return false;
      visited.add(cur.id);
      if (!activeSet.has(cur.id)) return false;
      if (!cur.parent_id) return true;
      cur = byId.get(cur.parent_id);
    }
    return false;
  }

  const visibleItems = baseItems.filter(isPathVisible);

  const sellableIds = visibleItems.filter((i) => !i.has_children).map((i) => i.id);
  const metaMap = new Map<string, { price_usd: number; stock_available: number | null }>();

  if (sellableIds.length > 0) {
    const { data: metaRows } = await supabase.rpc("catalog_item_meta", {
      p_item_ids: sellableIds,
    });
    (metaRows || []).forEach((m) => {
      metaMap.set(m.item_id, {
        price_usd: Number(m.price_usd || 0),
        stock_available: m.stock_available,
      });
    });
  }

  const hasRelsProducts = visibleItems.some(
    (i) => (i as unknown as { external_provider?: string | null }).external_provider === "rels_store"
  );

  const enriched = visibleItems.map((it) => {
    const meta = metaMap.get(it.id);
    const {
      external_provider,
      external_product_id: _epid,
      external_meta,
      ...safeItem
    } = it as unknown as Record<string, unknown>;
    void _epid;

    const priceUsd = meta?.price_usd ?? 0;
    const minQty = Number((it as unknown as { min_quantity?: number }).min_quantity || 1);
    const maxQty = Number((it as unknown as { max_quantity?: number }).max_quantity || 1);
    const extMetaObj = (external_meta || {}) as { porCantidad?: { minimo?: number; maximo?: number } };
    const hasPorCantidad = external_provider === "rels_store" && Boolean(extMetaObj?.porCantidad);
    const isHundredPackPrice =
      hasPorCantidad && /^100\s/i.test(it.name) && Number(priceUsd) > 0.25;
    const unitDivisor = isHundredPackPrice ? 100 : 1;
    const defaultQty = isHundredPackPrice ? 100 : minQty;

    return {
      ...safeItem,
      id: it.id,
      parent_id: it.parent_id,
      level: it.level,
      name: it.name,
      slug: it.slug,
      description: it.description,
      image_url: it.image_url,
      has_children: it.has_children,
      stock_batch_id: it.stock_batch_id,
      is_featured: it.is_featured,
      sort_order: it.sort_order,
      min_quantity: minQty,
      max_quantity: maxQty,
      unit_divisor: unitDivisor,
      default_quantity: defaultQty,
      font_family: (it as unknown as { font_family?: string | null }).font_family || null,
      chip_style: (it as unknown as { chip_style?: Record<string, string> | null }).chip_style || {},
      price_usd: priceUsd,
      stock_available: meta?.stock_available ?? null,
      custom_fields: it.catalog_custom_fields || [],
    };
  });

  if (includeTree) {
    return NextResponse.json({ items: enriched, hasRelsProducts });
  }

  return NextResponse.json({
    categories: enriched.filter((i) => i.parent_id === null),
    featuredSellable: enriched.filter((i) => !i.has_children).slice(0, 8),
  });
}
