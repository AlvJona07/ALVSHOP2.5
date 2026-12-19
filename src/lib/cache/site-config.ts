import { cacheGet, cacheSet } from "@/lib/redis/store";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CurrencyInfo } from "@/lib/constants";
import type {
  BrandingState,
  PaymentMethodInfo,
  SocialLinkInfo,
  StoreAnnouncementInfo,
} from "@/components/providers/AppProvider";

export interface BootstrapPayload {
  branding: Partial<BrandingState> | null;
  currencies: CurrencyInfo[];
  paymentMethods: PaymentMethodInfo[];
  socialLinks: SocialLinkInfo[];
  announcements: StoreAnnouncementInfo[];
}

/**
 * Lee y cachea la configuración global pública (Branding, Monedas, Métodos de Pago, Redes)
 * por 120 segundos (invalidada automáticamente con cacheInvalidate("alv:bootstrap:v1")).
 * Compartida por generateMetadata(), RootLayout() y /api/bootstrap.
 */
export async function getCachedBootstrap(): Promise<BootstrapPayload> {
  const cached = await cacheGet<BootstrapPayload>("alv:bootstrap:v1");
  if (cached) return cached;

  const admin = getSupabaseAdminClient();
  const [brandingRes, curRes, pmRes, socialRes, annRes] = await Promise.all([
    admin.from("branding_settings").select("*").eq("id", 1).maybeSingle(),
    admin
      .from("currencies")
      .select("code, name, symbol, rate_to_usd, decimals")
      .eq("is_active", true)
      .order("sort_order"),
    admin
      .from("payment_methods")
      .select("*")
      .eq("is_active", true)
      .order("sort_order"),
    admin
      .from("social_links")
      .select("id, label, icon_url, url")
      .eq("is_active", true)
      .order("sort_order"),
    admin
      .from("store_announcements")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);

  const branding: Partial<BrandingState> | null = brandingRes.data
    ? {
        ...brandingRes.data,
        hero_media_type:
          brandingRes.data.hero_media_type === "video" ? "video" : "image",
      }
    : null;

  const paymentMethods: PaymentMethodInfo[] = (pmRes.data || []).map((m) => ({
    ...m,
    account_details:
      m.account_details &&
      typeof m.account_details === "object" &&
      !Array.isArray(m.account_details)
        ? (m.account_details as Record<string, string>)
        : {},
  }));

  const payload: BootstrapPayload = {
    branding,
    currencies: curRes.data || [],
    paymentMethods,
    socialLinks: socialRes.data || [],
    announcements: (annRes.data || []) as StoreAnnouncementInfo[],
  };

  await cacheSet("alv:bootstrap:v1", payload, 120);
  return payload;
}

export interface PublicCatalogSummary {
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    image_url: string | null;
    has_children: boolean;
  }>;
  featuredSellable: Array<{
    id: string;
    name: string;
    description: string | null;
    image_url: string | null;
    price_usd: string | number;
    stock_available: number | null;
    stock_batch_id: string | null;
    external_provider?: string | null;
    external_product_id?: string | null;
    custom_fields: Array<{
      id: string;
      label: string;
      field_key: string;
      field_type: string;
      validation: "numbers" | "letters" | "alphanumeric" | "email" | "any";
      is_required: boolean;
      max_length: number;
      placeholder: string | null;
      use_player_validator: boolean;
    }>;
  }>;
}

/**
 * Obtiene categorías raíz y productos destacados desde caché para SSR instantáneo en Home.
 */
export async function getCachedHomeCatalog(): Promise<PublicCatalogSummary> {
  const cached = await cacheGet<PublicCatalogSummary>("alv:catalog:base:v1:home");
  if (cached) return cached;

  const admin = getSupabaseAdminClient();
  const { data: rows } = await admin
    .from("catalog_items")
    .select("*, catalog_custom_fields(*)")
    .eq("is_active", true)
    .order("sort_order");

  const baseItems = (rows ?? []) as Array<{
    id: string;
    parent_id: string | null;
    name: string;
    slug: string;
    description: string | null;
    image_url: string | null;
    has_children: boolean;
    stock_batch_id: string | null;
    external_provider?: string | null;
    external_product_id?: string | null;
    catalog_custom_fields: PublicCatalogSummary["featuredSellable"][number]["custom_fields"];
  }>;

  const activeSet = new Set(baseItems.map((i) => i.id));
  const byId = new Map(baseItems.map((i) => [i.id, i]));

  const isPathVisible = (item: (typeof baseItems)[number]): boolean => {
    const visited = new Set<string>();
    let cur: (typeof baseItems)[number] | undefined = item;
    while (cur) {
      if (visited.has(cur.id)) return false;
      visited.add(cur.id);
      if (!activeSet.has(cur.id)) return false;
      if (!cur.parent_id) return true;
      cur = byId.get(cur.parent_id);
    }
    return false;
  };

  const visible = baseItems.filter(isPathVisible);
  const sellable = visible.filter((i) => !i.has_children).slice(0, 8);
  const sellableIds = sellable.map((i) => i.id);

  const metaMap = new Map<string, { price_usd: number; stock_available: number | null }>();
  if (sellableIds.length > 0) {
    const { data: metaRows } = await admin.rpc("catalog_item_meta", {
      p_item_ids: sellableIds,
    });
    (metaRows || []).forEach((m) => {
      metaMap.set(m.item_id, {
        price_usd: Number(m.price_usd || 0),
        stock_available: m.stock_available,
      });
    });
  }

  const result: PublicCatalogSummary = {
    categories: visible
      .filter((i) => i.parent_id === null)
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        image_url: c.image_url,
        has_children: c.has_children,
      })),
    featuredSellable: sellable.map((it) => {
      const meta = metaMap.get(it.id);
      return {
        id: it.id,
        name: it.name,
        description: it.description,
        image_url: it.image_url,
        price_usd: meta?.price_usd ?? 0,
        stock_available: meta?.stock_available ?? null,
        stock_batch_id: it.stock_batch_id,
        external_provider: it.external_provider ?? null,
        external_product_id: it.external_product_id ?? null,
        custom_fields: it.catalog_custom_fields || [],
      };
    }),
  };

  await cacheSet("alv:catalog:base:v1:home", result, 90);
  return result;
}
