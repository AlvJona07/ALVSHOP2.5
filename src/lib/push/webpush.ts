import * as webpush from "web-push";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AdminPermission } from "@/lib/constants";

let vapidConfigured = false;

function ensureVapid() {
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
}

async function deliverToSubscriptions(
  subs: { id: string; endpoint: string; p256dh: string; auth: string }[],
  payload: PushPayload
) {
  if (!ensureVapid() || subs.length === 0) return;
  const admin = getSupabaseAdminClient();
  const bodyStr = JSON.stringify(payload);

  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          bodyStr
        );
      } catch (err: unknown) {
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
}

/**
 * Envía Web Push nativo al dispositivo de un cliente específico (Matriz 3.2:
 * Pago Confirmado, Recarga de Saldo Acreditada, Pedido Completado).
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  try {
    const admin = getSupabaseAdminClient();
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", userId);
    if (subs?.length) {
      await deliverToSubscriptions(subs, payload);
    }
  } catch {
    // Nunca interrumpir flujo financiero por fallo de transporte Push
  }
}

/**
 * Envía Web Push nativo exclusivamente a Administradores con permiso en el área
 * (Matriz 3.2: Pedido Nuevo, Nueva Solicitud de Recarga, Nueva Publicación en Feed,
 * Nuevo Me Gusta y Nuevo Comentario bajo auditoría administrativa).
 */
export async function sendPushToAdmins(
  permission: AdminPermission,
  payload: PushPayload
): Promise<void> {
  try {
    const admin = getSupabaseAdminClient();
    const { data: admins } = await admin
      .from("profiles")
      .select("id, role, admin_permissions")
      .in("role", ["admin_principal", "admin_secundario"])
      .eq("is_suspended", false);

    if (!admins?.length) return;

    const targetIds = admins
      .filter((a) => {
        if (a.role === "admin_principal") return true;
        const perms = Array.isArray(a.admin_permissions) ? (a.admin_permissions as string[]) : [];
        return perms.includes(permission);
      })
      .map((a) => a.id);

    if (!targetIds.length) return;

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", targetIds);

    if (subs?.length) {
      await deliverToSubscriptions(subs, payload);
    }
  } catch {
    // ignore transport errors
  }
}
