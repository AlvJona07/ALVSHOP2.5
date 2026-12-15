import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import { sanitizePlainText } from "@/lib/security/sanitize";
import {
  DEFAULT_EVENTS_CONFIG,
  getNotificationSettings,
  isVapidConfigured,
  sendPushBroadcast,
} from "@/lib/push/webpush";

export async function GET() {
  try {
    await requireAdminContext("notifications");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const admin = getSupabaseAdminClient();
  const [settings, subsRes, profilesRes, catalogRes, logsRes] = await Promise.all([
    getNotificationSettings(true),
    admin.from("push_subscriptions").select("id, user_id"),
    admin.from("profiles").select("id, role"),
    admin
      .from("catalog_items")
      .select(
        "id, parent_id, level, name, slug, image_url, has_children, is_active, push_enabled, push_trigger, push_title, push_body" as never
      )
      .order("level")
      .order("name"),
    admin
      .from("push_broadcast_logs" as never)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const roleMap = new Map((profilesRes.data || []).map((p) => [p.id, p.role]));
  const subs = subsRes.data || [];
  let adminDevices = 0;
  let userDevices = 0;
  for (const s of subs) {
    const r = roleMap.get(s.user_id);
    if (r === "admin_principal" || r === "admin_secundario") adminDevices += 1;
    else userDevices += 1;
  }

  const allNodes = (catalogRes.data || []) as unknown as {
    id: string;
    parent_id: string | null;
    level: string;
    name: string;
    slug: string;
    image_url: string | null;
    has_children: boolean;
    is_active: boolean;
    push_enabled?: boolean;
    push_trigger?: "paid" | "completed" | "both";
    push_title?: string | null;
    push_body?: string | null;
  }[];

  const nameMap = new Map(allNodes.map((n) => [n.id, n.name]));
  const sellableItems = allNodes
    .filter((n) => !n.has_children && (n.level === "product" || n.level === "subproduct"))
    .map((n) => ({
      ...n,
      parent_name: n.parent_id ? nameMap.get(n.parent_id) || null : null,
      push_enabled: n.push_enabled !== false,
      push_trigger: n.push_trigger || "completed",
      push_title: n.push_title || "",
      push_body: n.push_body || "",
    }));

  return NextResponse.json({
    settings,
    stats: {
      totalDevices: subs.length,
      adminDevices,
      userDevices,
      vapidConfigured: isVapidConfigured(),
      totalSellable: sellableItems.length,
      linkedSellable: sellableItems.filter(
        (i) => i.push_enabled && i.push_title.trim().length > 0 && i.push_body.trim().length > 0
      ).length,
    },
    catalogItems: sellableItems,
    broadcastLogs: logsRes.data || [],
  });
}

const SaveGlobalSchema = z.object({
  action: z.literal("save_global"),
  push_enabled: z.boolean(),
  prompt_users_enabled: z.boolean(),
  events_config: z
    .record(
      z.string(),
      z.object({
        enabled: z.boolean().optional().default(true),
        title: z.string().max(140).optional().default(""),
        body: z.string().max(320).optional().default(""),
      })
    )
    .optional()
    .default({}),
});

const SaveCatalogItemSchema = z.object({
  action: z.literal("save_catalog_item"),
  itemId: z.string().uuid(),
  push_enabled: z.boolean(),
  push_trigger: z.enum(["paid", "completed", "both"]),
  push_title: z.string().max(140),
  push_body: z.string().max(320),
});

const FillMissingSchema = z.object({
  action: z.literal("fill_missing_catalog"),
});

export async function PATCH(req: NextRequest) {
  try {
    await requireAdminContext("notifications");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const raw = await req.json().catch(() => ({}));
  const admin = getSupabaseAdminClient();

  if (raw?.action === "save_global") {
    let parsed: z.infer<typeof SaveGlobalSchema>;
    try {
      parsed = SaveGlobalSchema.parse(raw);
    } catch {
      return NextResponse.json({ error: "Configuración global inválida." }, { status: 400 });
    }

    const sanitizedEvents: Record<string, { enabled: boolean; title: string; body: string }> = {};
    for (const key of Object.keys(DEFAULT_EVENTS_CONFIG)) {
      const def = DEFAULT_EVENTS_CONFIG[key];
      const incoming = parsed.events_config?.[key];
      sanitizedEvents[key] = {
        enabled: incoming ? Boolean(incoming.enabled) : def.enabled,
        title: sanitizePlainText(incoming?.title || def.title, 140) || def.title,
        body: sanitizePlainText(incoming?.body || def.body, 320) || def.body,
      };
    }

    const { error } = await admin
      .from("notification_settings" as never)
      .upsert(
        {
          id: 1,
          push_enabled: parsed.push_enabled,
          prompt_users_enabled: parsed.prompt_users_enabled,
          events_config: sanitizedEvents,
          updated_at: new Date().toISOString(),
        } as never,
        { onConflict: "id" }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await cacheInvalidate("alv:notification_settings:v1");
    return NextResponse.json({
      ok: true,
      settings: {
        push_enabled: parsed.push_enabled,
        prompt_users_enabled: parsed.prompt_users_enabled,
        events_config: sanitizedEvents,
      },
    });
  }

  if (raw?.action === "save_catalog_item") {
    let parsed: z.infer<typeof SaveCatalogItemSchema>;
    try {
      parsed = SaveCatalogItemSchema.parse(raw);
    } catch {
      return NextResponse.json({ error: "Datos de notificación del producto inválidos." }, { status: 400 });
    }

    const { error } = await admin
      .from("catalog_items")
      .update(
        {
          push_enabled: parsed.push_enabled,
          push_trigger: parsed.push_trigger,
          push_title: sanitizePlainText(parsed.push_title, 140) || null,
          push_body: sanitizePlainText(parsed.push_body, 320) || null,
        } as never
      )
      .eq("id", parsed.itemId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true });
  }

  if (raw?.action === "fill_missing_catalog") {
    try {
      FillMissingSchema.parse(raw);
    } catch {
      return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }

    const { data: items } = await admin
      .from("catalog_items")
      .select("id, push_title, push_body" as never)
      .eq("has_children", false)
      .in("level", ["product", "subproduct"]);

    const rows = (items || []) as unknown as {
      id: string;
      push_title?: string | null;
      push_body?: string | null;
    }[];

    let updated = 0;
    for (const row of rows) {
      const needsTitle = !row.push_title || !row.push_title.trim();
      const needsBody = !row.push_body || !row.push_body.trim();
      if (needsTitle || needsBody) {
        await admin
          .from("catalog_items")
          .update(
            {
              push_enabled: true,
              push_title: needsTitle
                ? "¡Tu compra de {producto} está lista!"
                : row.push_title,
              push_body: needsBody
                ? "Pedido {pedido}: {producto} fue procesado con éxito en ALV SHOP."
                : row.push_body,
            } as never
          )
          .eq("id", row.id);
        updated += 1;
      }
    }

    await cacheInvalidate("alv:catalog:base:v1");
    return NextResponse.json({ ok: true, updated });
  }

  return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
}

const BroadcastSchema = z.object({
  audience: z.enum(["all", "customers", "resellers", "admins"]),
  title: z.string().min(2).max(140),
  body: z.string().min(2).max(320),
  url: z.string().max(260).optional(),
  catalogItemId: z.string().uuid().nullable().optional(),
});

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    const ctx = await requireAdminContext("notifications");
    userId = ctx.user.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let parsed: z.infer<typeof BroadcastSchema>;
  try {
    parsed = BroadcastSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Completa el título y mensaje del aviso." }, { status: 400 });
  }

  const cleanTitle = sanitizePlainText(parsed.title, 140);
  const cleanBody = sanitizePlainText(parsed.body, 320);
  const cleanUrl = parsed.url?.trim() || "/tienda";

  const delivery = await sendPushBroadcast(parsed.audience, {
    title: cleanTitle,
    body: cleanBody,
    url: cleanUrl,
    tag: `broadcast-${Date.now()}`,
  });

  const admin = getSupabaseAdminClient();
  await admin.from("push_broadcast_logs" as never).insert({
    sent_by: userId,
    audience: parsed.audience,
    catalog_item_id: parsed.catalogItemId || null,
    title: cleanTitle,
    body: cleanBody,
    url: cleanUrl,
    total_devices: delivery.total,
    sent_count: delivery.sent,
    failed_count: delivery.failed,
  } as never);

  return NextResponse.json({ ok: true, delivery });
}
