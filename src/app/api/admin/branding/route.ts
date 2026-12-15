import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";
import { normalizeFontName } from "@/lib/fonts";

export async function PATCH(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("branding"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  if (body.hero_media_url && !isSafeHttpUrl(body.hero_media_url)) {
    return NextResponse.json({ error: "URL de Hero no válida." }, { status: 400 });
  }
  if (body.logo_url && !isSafeHttpUrl(body.logo_url)) {
    return NextResponse.json({ error: "URL de Logo no válida." }, { status: 400 });
  }
  if (body.favicon_url && !isSafeHttpUrl(body.favicon_url)) {
    return NextResponse.json({ error: "URL de Favicon no válida." }, { status: 400 });
  }

  const patch = {
    store_name: sanitizePlainText(body.store_name || "ALV SHOP", 60),
    logo_url: body.logo_url || null,
    favicon_url: body.favicon_url || null,
    hero_title: sanitizePlainText(body.hero_title || "", 160),
    hero_subtitle: sanitizePlainText(body.hero_subtitle || "", 300),
    hero_cta_text: sanitizePlainText(body.hero_cta_text || "Ir a la tienda", 40),
    hero_cta_url: sanitizePlainText(body.hero_cta_url || "/tienda", 200),
    hero_media_url: body.hero_media_url || null,
    primary_color: /^#[0-9A-Fa-f]{6}$/.test(body.primary_color || "")
      ? body.primary_color
      : "#0066FF",
    accent_color: /^#[0-9A-Fa-f]{6}$/.test(body.accent_color || "")
      ? body.accent_color
      : "#38BDF8",
    christmas_mode: false,
    snow_enabled: false,
    show_hero_badge: Boolean(body.show_hero_badge),
    show_hero_highlights: Boolean(body.show_hero_highlights),
    whatsapp_number: String(body.whatsapp_number || "").replace(/[^0-9+]/g, "").slice(0, 20),
    footer_description: sanitizePlainText(body.footer_description || "", 300),
    maintenance_mode: Boolean(body.maintenance_mode),
    font_headings: normalizeFontName(body.font_headings, "Inter"),
    font_body: normalizeFontName(body.font_body, "Inter"),
    font_buttons: normalizeFontName(body.font_buttons, "Inter"),
    font_catalog: normalizeFontName(body.font_catalog, "Inter"),
    default_gift_message: sanitizePlainText(body.default_gift_message || "", 88),
    allow_reseller_gift_message: body.allow_reseller_gift_message !== false,
    likes_layout: body.likes_layout === "row" ? "row" : "grid",
  };

  const { error } = await supabase
    .from("branding_settings")
    .update(patch as never)
    .eq("id", 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await Promise.all([
    cacheInvalidate("alv:bootstrap:v1"),
    cacheInvalidate("alv:brand:push_icon:v1"),
  ]);
  return NextResponse.json({ ok: true });
}

// Atajo rápido de fotografías del catálogo (Sección 5.8)
export async function PUT(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("branding");
    const { itemId, imageUrl } = await req.json();
    if (imageUrl && !isSafeHttpUrl(imageUrl)) {
      return NextResponse.json({ error: "URL de imagen inválida." }, { status: 400 });
    }
    const { error } = await supabase
      .from("catalog_items")
      .update({ image_url: imageUrl || null })
      .eq("id", itemId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
