import * as webpush from "web-push";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheGet, cacheSet } from "@/lib/redis/store";
import type { AdminPermission } from "@/lib/constants";

let vapidConfigured = false;

export function isVapidConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  return Boolean(pub && priv);
}

function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT || "mailto:soporte@alvshop.com";
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subj, pub, priv);
  vapidConfigured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  image?: string;
}

export interface PushDeliveryResult {
  total: number;
  sent: number;
  failed: number;
}

export interface EventNotificationConfig {
  enabled: boolean;
  title: string;
  body: string;
}

export interface GlobalNotificationSettings {
  push_enabled: boolean;
  prompt_users_enabled: boolean;
  events_config: Record<string, EventNotificationConfig>;
}

const NOTIF_SETTINGS_CACHE_KEY = "alv:notification_settings:v1";

export const DEFAULT_EVENTS_CONFIG: Record<string, EventNotificationConfig> = {
  order_created: {
    enabled: true,
    title: "Pedido Nuevo · {pedido}",
    body: "Nueva orden {pedido} de {producto} pendiente por verificación.",
  },
  order_paid: {
    enabled: true,
    title: "Pago Confirmado · {pedido}",
    body: "Tu pago de {producto} fue verificado y el pedido pasó a Procesando.",
  },
  order_completed: {
    enabled: true,
    title: "¡Pedido {pedido} Completado!",
    body: "Tu compra de {producto} fue entregada exitosamente.",
  },
  order_rejected: {
    enabled: true,
    title: "Pedido {pedido} Rechazado",
    body: "Tu pedido {pedido} fue rechazado. Revisa los detalles o contacta soporte.",
  },
  topup_created: {
    enabled: true,
    title: "Nueva Solicitud de Recarga",
    body: "Un cliente envió un comprobante manual de recarga para verificación.",
  },
  topup_approved: {
    enabled: true,
    title: "Recarga de Saldo Acreditada",
    body: "Tu recarga de saldo fue acreditada a tu billetera ALV SHOP.",
  },
  support_new_ticket: {
    enabled: true,
    title: "Nuevo Ticket de Soporte #{ticket}",
    body: "Motivo: {motivo}",
  },
  support_reply_user: {
    enabled: true,
    title: "Soporte ALV SHOP respondió",
    body: "{mensaje}",
  },
  support_reply_admin: {
    enabled: true,
    title: "Nuevo mensaje en Ticket #{ticket}",
    body: "{mensaje}",
  },
  feed_new_post: {
    enabled: true,
    title: "Nueva Publicación en Feed",
    body: "Hay contenido pendiente en la cola de moderación.",
  },
  feed_like: {
    enabled: true,
    title: "Nuevo Me Gusta en Feed",
    body: "Actividad social registrada en la comunidad.",
  },
  feed_comment: {
    enabled: true,
    title: "Nuevo Comentario en Feed",
    body: "Nuevo comentario publicado en la comunidad.",
  },
};

export async function getNotificationSettings(
  bypassCache = false
): Promise<GlobalNotificationSettings> {
  if (!bypassCache) {
    const cached = await cacheGet<GlobalNotificationSettings>(NOTIF_SETTINGS_CACHE_KEY);
    if (cached) return cached;
  }

  try {
    const admin = getSupabaseAdminClient();
    const { data } = await admin
      .from("notification_settings" as never)
      .select("push_enabled, prompt_users_enabled, events_config")
      .eq("id", 1)
      .maybeSingle();

    const row = data as Partial<GlobalNotificationSettings> | null;
    const merged: GlobalNotificationSettings = {
      push_enabled: row?.push_enabled ?? true,
      prompt_users_enabled: row?.prompt_users_enabled ?? true,
      events_config: {
        ...DEFAULT_EVENTS_CONFIG,
        ...(row?.events_config || {}),
      },
    };
    await cacheSet(NOTIF_SETTINGS_CACHE_KEY, merged, 60);
    return merged;
  } catch {
    return {
      push_enabled: true,
      prompt_users_enabled: true,
      events_config: DEFAULT_EVENTS_CONFIG,
    };
  }
}

export function interpolatePushTemplate(
  template: string,
  vars: Record<string, string | number | null | undefined>
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null && String(val).trim() !== ""
      ? String(val)
      : "";
  });
}

async function getBrandPushIcon(): Promise<string> {
  const cached = await cacheGet<string>("alv:brand:push_icon:v1");
  if (cached) return cached;
  try {
    const admin = getSupabaseAdminClient();
    const { data } = await admin
      .from("branding_settings")
      .select("logo_url, favicon_url" as never)
      .eq("id", 1)
      .maybeSingle();
    const row = data as { logo_url?: string | null; favicon_url?: string | null } | null;
    const icon = row?.logo_url || row?.favicon_url || "/favicon.ico";
    await cacheSet("alv:brand:push_icon:v1", icon, 120);
    return icon;
  } catch {
    return "/favicon.ico";
  }
}

async function deliverToSubscriptions(
  subs: { id: string; endpoint: string; p256dh: string; auth: string }[],
  payload: PushPayload
): Promise<PushDeliveryResult> {
  if (!ensureVapid() || subs.length === 0) {
    return { total: subs.length, sent: 0, failed: 0 };
  }

  const admin = getSupabaseAdminClient();
  const brandIcon = await getBrandPushIcon();
  const enrichedPayload = {
    ...payload,
    icon: payload.icon || brandIcon,
    badge: payload.icon || brandIcon,
  };
  const bodyStr = JSON.stringify(enrichedPayload);
  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          bodyStr,
          { TTL: 86400, urgency: "high" }
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          err && typeof err === "object" && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
        }
      }
    })
  );

  return { total: subs.length, sent, failed };
}

/**
 * Envía Web Push nativo al dispositivo de un cliente específico.
 */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  eventKey?: string
): Promise<PushDeliveryResult> {
  try {
    const settings = await getNotificationSettings();
    if (!settings.push_enabled) return { total: 0, sent: 0, failed: 0 };
    if (eventKey && settings.events_config[eventKey]?.enabled === false) {
      return { total: 0, sent: 0, failed: 0 };
    }

    const admin = getSupabaseAdminClient();
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", userId);

    if (subs?.length) {
      return await deliverToSubscriptions(subs, payload);
    }
    return { total: 0, sent: 0, failed: 0 };
  } catch {
    return { total: 0, sent: 0, failed: 0 };
  }
}

/**
 * Envía la notificación vinculada a un producto/subproducto del catálogo cuando se paga o completa una orden.
 * Si el producto tiene texto personalizado y está habilitado para ese momento, lo usa; si no, usa la plantilla global.
 */
export async function sendPushForOrderItem(params: {
  userId: string;
  itemId?: string | null;
  itemName?: string | null;
  orderId: string;
  orderCode?: string | null;
  phase: "paid" | "completed" | "rejected";
  amountUsd?: number | null;
  url?: string;
}): Promise<PushDeliveryResult> {
  try {
    const settings = await getNotificationSettings();
    if (!settings.push_enabled) return { total: 0, sent: 0, failed: 0 };

    const eventKey =
      params.phase === "completed"
        ? "order_completed"
        : params.phase === "rejected"
        ? "order_rejected"
        : "order_paid";

    const globalTpl = settings.events_config[eventKey] || DEFAULT_EVENTS_CONFIG[eventKey];
    const orderLabel = params.orderCode || `#${params.orderId.slice(0, 8)}`;
    let productName = params.itemName || "tu pedido";
    let customTitle: string | null = null;
    let customBody: string | null = null;
    let itemPushEnabled = true;
    let itemTrigger: string = "completed";
    let itemImage: string | undefined;

    if (params.itemId) {
      const admin = getSupabaseAdminClient();
      const { data: item } = await admin
        .from("catalog_items")
        .select("name, image_url, push_enabled, push_trigger, push_title, push_body" as never)
        .eq("id", params.itemId)
        .maybeSingle();

      const row = item as {
        name?: string;
        image_url?: string | null;
        push_enabled?: boolean;
        push_trigger?: string;
        push_title?: string | null;
        push_body?: string | null;
      } | null;

      if (row) {
        if (row.name) productName = row.name;
        if (row.image_url) itemImage = row.image_url;
        itemPushEnabled = row.push_enabled !== false;
        itemTrigger = row.push_trigger || "completed";
        if (row.push_title?.trim()) customTitle = row.push_title.trim();
        if (row.push_body?.trim()) customBody = row.push_body.trim();
      }
    }

    if (params.phase !== "rejected" && !itemPushEnabled) {
      return { total: 0, sent: 0, failed: 0 };
    }
    if (globalTpl && globalTpl.enabled === false) {
      return { total: 0, sent: 0, failed: 0 };
    }

    const useItemTemplate =
      params.phase !== "rejected" &&
      (itemTrigger === "both" || itemTrigger === params.phase);

    const vars = {
      producto: productName,
      pedido: orderLabel,
      estado:
        params.phase === "completed"
          ? "Completado"
          : params.phase === "rejected"
          ? "Rechazado"
          : "Procesando",
      monto:
        params.amountUsd !== undefined && params.amountUsd !== null
          ? `$${Number(params.amountUsd).toFixed(2)} USD`
          : "",
    };

    const title = interpolatePushTemplate(
      (useItemTemplate && customTitle) || globalTpl.title,
      vars
    );
    const body = interpolatePushTemplate(
      (useItemTemplate && customBody) || globalTpl.body,
      vars
    );

    return await sendPushToUser(params.userId, {
      title,
      body,
      url: params.url || "/perfil?tab=billetera",
      tag: `order-${params.orderId}`,
      image: itemImage,
    });
  } catch {
    return { total: 0, sent: 0, failed: 0 };
  }
}

/**
 * Envía Web Push nativo exclusivamente a Administradores con permiso en el área.
 */
export async function sendPushToAdmins(
  permission: AdminPermission,
  payload: PushPayload,
  eventKey?: string
): Promise<PushDeliveryResult> {
  try {
    const settings = await getNotificationSettings();
    if (!settings.push_enabled) return { total: 0, sent: 0, failed: 0 };
    if (eventKey && settings.events_config[eventKey]?.enabled === false) {
      return { total: 0, sent: 0, failed: 0 };
    }

    const admin = getSupabaseAdminClient();
    const { data: admins } = await admin
      .from("profiles")
      .select("id, role, admin_permissions")
      .in("role", ["admin_principal", "admin_secundario"])
      .eq("is_suspended", false);

    if (!admins?.length) return { total: 0, sent: 0, failed: 0 };

    const targetIds = admins
      .filter((a) => {
        if (a.role === "admin_principal") return true;
        const perms = Array.isArray(a.admin_permissions) ? (a.admin_permissions as string[]) : [];
        return perms.includes(permission);
      })
      .map((a) => a.id);

    if (!targetIds.length) return { total: 0, sent: 0, failed: 0 };

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", targetIds);

    if (subs?.length) {
      return await deliverToSubscriptions(subs, payload);
    }
    return { total: 0, sent: 0, failed: 0 };
  } catch {
    return { total: 0, sent: 0, failed: 0 };
  }
}

/**
 * Envía un aviso masivo (Broadcast) a todos los dispositivos o a un segmento de usuarios.
 */
export async function sendPushBroadcast(
  audience: "all" | "customers" | "resellers" | "admins",
  payload: PushPayload
): Promise<PushDeliveryResult> {
  try {
    const admin = getSupabaseAdminClient();
    let userIds: string[] | null = null;

    if (audience === "admins") {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .in("role", ["admin_principal", "admin_secundario"])
        .eq("is_suspended", false);
      userIds = (data || []).map((r) => r.id);
    } else if (audience === "customers") {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .eq("role", "user")
        .like("rank", "cliente_%")
        .eq("is_suspended", false);
      userIds = (data || []).map((r) => r.id);
    } else if (audience === "resellers") {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .like("rank", "revendedor_%")
        .eq("is_suspended", false);
      userIds = (data || []).map((r) => r.id);
    }

    let query = admin.from("push_subscriptions").select("id, endpoint, p256dh, auth");
    if (userIds !== null) {
      if (userIds.length === 0) return { total: 0, sent: 0, failed: 0 };
      query = query.in("user_id", userIds);
    }

    const { data: subs } = await query;
    if (!subs?.length) return { total: 0, sent: 0, failed: 0 };
    return await deliverToSubscriptions(subs, payload);
  } catch {
    return { total: 0, sent: 0, failed: 0 };
  }
}
