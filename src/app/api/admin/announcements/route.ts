import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";

const AnnouncementSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["maintenance", "whatsapp_channel"]).default("maintenance"),
  target_scope: z.string().trim().min(1).max(120).default("home"),
  target_label: z.string().trim().min(1).max(160).default("Inicio"),
  is_active: z.boolean().default(false),
  pause_purchases: z.boolean().default(false),
  title: z.string().trim().min(1).max(180),
  subtitle: z.string().trim().max(180).nullable().optional(),
  message: z.string().trim().min(1).max(1500),
  active_services_note: z.string().trim().max(400).nullable().optional(),
  cta_primary_text: z.string().trim().min(1).max(120).default("ENTENDIDO / SEGUIR EN LA TIENDA"),
  cta_primary_url: z.string().trim().max(500).nullable().optional(),
  cta_secondary_text: z.string().trim().max(120).nullable().optional(),
  whatsapp_url: z.string().trim().max(500).nullable().optional(),
  icon_type: z.enum(["warning", "diamond", "gift", "flame", "whatsapp"]).default("warning"),
  sort_order: z.number().int().min(0).max(9999).default(0),
});

const QuickToggleSchema = z.object({
  id: z.string().uuid(),
  is_active: z.boolean().optional(),
  pause_purchases: z.boolean().optional(),
});

async function requireAnyAnnouncementAdmin() {
  try {
    return await requireAdminContext("branding");
  } catch {
    return await requireAdminContext("social");
  }
}

export async function GET() {
  try {
    await requireAnyAnnouncementAdmin();
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const admin = getSupabaseAdminClient();
  const [annRes, catRes] = await Promise.all([
    admin
      .from("store_announcements")
      .select("*")
      .order("kind", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    admin
      .from("catalog_items")
      .select("id, parent_id, name, slug, level, has_children")
      .eq("is_active", true)
      .eq("has_children", true)
      .order("sort_order", { ascending: true }),
  ]);

  return NextResponse.json({
    announcements: annRes.data || [],
    categories: catRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  try {
    await requireAnyAnnouncementAdmin();
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let parsed: z.infer<typeof AnnouncementSchema>;
  try {
    parsed = AnnouncementSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos del aviso inválidos." }, { status: 400 });
  }

  const primaryUrl = parsed.cta_primary_url?.trim() || null;
  const waUrl = parsed.whatsapp_url?.trim() || null;
  if (primaryUrl && !isSafeHttpUrl(primaryUrl)) {
    return NextResponse.json({ error: "El enlace principal debe iniciar con https://" }, { status: 400 });
  }
  if (waUrl && !isSafeHttpUrl(waUrl)) {
    return NextResponse.json({ error: "El enlace de WhatsApp debe iniciar con https://" }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const payload = {
    kind: parsed.kind,
    target_scope: parsed.target_scope,
    target_label: sanitizePlainText(parsed.target_label, 160),
    is_active: parsed.is_active,
    pause_purchases: parsed.pause_purchases,
    title: sanitizePlainText(parsed.title, 180),
    subtitle: parsed.subtitle ? sanitizePlainText(parsed.subtitle, 180) : null,
    message: sanitizePlainText(parsed.message, 1500),
    active_services_note: parsed.active_services_note
      ? sanitizePlainText(parsed.active_services_note, 400)
      : null,
    cta_primary_text: sanitizePlainText(parsed.cta_primary_text, 120),
    cta_primary_url: primaryUrl,
    cta_secondary_text: parsed.cta_secondary_text
      ? sanitizePlainText(parsed.cta_secondary_text, 120)
      : null,
    whatsapp_url: waUrl,
    icon_type: parsed.icon_type,
    sort_order: parsed.sort_order,
    updated_at: new Date().toISOString(),
  };

  if (parsed.id) {
    const { data, error } = await admin
      .from("store_announcements")
      .update(payload)
      .eq("id", parsed.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:bootstrap:v1");
    return NextResponse.json({ ok: true, announcement: data });
  }

  const { data, error } = await admin
    .from("store_announcements")
    .insert(payload)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await cacheInvalidate("alv:bootstrap:v1");
  return NextResponse.json({ ok: true, announcement: data });
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAnyAnnouncementAdmin();
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let parsed: z.infer<typeof QuickToggleSchema>;
  try {
    parsed = QuickToggleSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  const patch: {
    updated_at: string;
    is_active?: boolean;
    pause_purchases?: boolean;
  } = { updated_at: new Date().toISOString() };
  if (typeof parsed.is_active === "boolean") patch.is_active = parsed.is_active;
  if (typeof parsed.pause_purchases === "boolean") patch.pause_purchases = parsed.pause_purchases;

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("store_announcements")
    .update(patch)
    .eq("id", parsed.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await cacheInvalidate("alv:bootstrap:v1");
  return NextResponse.json({ ok: true, announcement: data });
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAnyAnnouncementAdmin();
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido." }, { status: 400 });

  const admin = getSupabaseAdminClient();
  const { error } = await admin.from("store_announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await cacheInvalidate("alv:bootstrap:v1");
  return NextResponse.json({ ok: true });
}
