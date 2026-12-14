import crypto from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type BotLogSource = "pin_bot" | "supplier_dispatch" | "binance_bot";
export type BotLogLevel = "info" | "success" | "warning" | "error";

export interface TranslatedBotError {
  title: string;
  message: string;
  level: "warning" | "error";
  suggestedStatus: "failed" | "manual_required";
}

/**
 * Traduce errores técnicos o en inglés de proveedores y de redeempins.com
 * a mensajes claros en español que el administrador entienda al instante.
 */
export function translateBotError(rawError?: string | null): TranslatedBotError {
  const raw = String(rawError || "").trim();
  const low = raw.toLowerCase();

  if (/captcha|turnstile|recaptcha|hcaptcha|cloudflare|human|bot\s*check|challenge/.test(low)) {
    return {
      title: "Requiere revisión manual (CAPTCHA detectado)",
      message:
        "El portal redeempins.com solicitó verificación humana (CAPTCHA). Por seguridad el bot se detuvo; presiona 'Ver PIN', canjéalo manualmente y cambia el estado a Canjeado.",
      level: "warning",
      suggestedStatus: "manual_required",
    };
  }

  if (
    /insufficient|saldo\s*insuficiente|not\s*enough\s*(balance|funds|credit)|low\s*balance|balance/.test(
      low
    )
  ) {
    return {
      title: "Saldo insuficiente en el proveedor",
      message:
        "La cuenta del proveedor no tiene saldo suficiente para cubrir esta recarga. Recarga fondos en el panel del proveedor y vuelve a intentar el pedido.",
      level: "error",
      suggestedStatus: "failed",
    };
  }

  if (
    /invalid\s*player|player\s*not\s*found|user\s*not\s*found|account\s*not\s*found|id\s*inv[aá]lid|jugador\s*no\s*encontrado|uid/.test(
      low
    )
  ) {
    return {
      title: "ID de jugador inválido o no encontrado",
      message:
        "El ID de jugador ingresado no existe o no coincide con la región del paquete. Verifica el ID con el cliente, edítalo en la bóveda y presiona 'Reintentar'.",
      level: "error",
      suggestedStatus: "failed",
    };
  }

  if (
    /already\s*(used|redeemed)|pin\s*(used|invalid|expired)|usado|ya\s*fue\s*canjeado|c[oó]digo\s*inv[aá]lido/.test(
      low
    )
  ) {
    return {
      title: "PIN rechazado o ya utilizado",
      message:
        "El portal indicó que el PIN es inválido, expiró o ya fue canjeado previamente. Revisa el código con 'Ver PIN' o solicita reposición al proveedor.",
      level: "error",
      suggestedStatus: "failed",
    };
  }

  if (/out\s*of\s*stock|sin\s*stock|agotado|unavailable/.test(low)) {
    return {
      title: "Producto sin stock en proveedor",
      message:
        "El proveedor reportó que este paquete está agotado temporalmente. Espera reposición o despacha manualmente.",
      level: "warning",
      suggestedStatus: "failed",
    };
  }

  if (/api_key_not_configured|unauthorized|401|403|forbidden|invalid\s*key/.test(low)) {
    return {
      title: "Error de clave o permisos en la API",
      message:
        "La API del proveedor está desactivada o rechazó la llave configurada. Revisa el estado de la integración en 5.13 Integraciones.",
      level: "error",
      suggestedStatus: "failed",
    };
  }

  if (/timeout|timed\s*out|abort|econnrefused|enotfound|fetch\s*failed|502|503|504/.test(low)) {
    return {
      title: "Tiempo de espera agotado / Sin respuesta externa",
      message:
        "El servidor externo tardó demasiado o no respondió. Espera unos segundos y presiona 'Reintentar con el Bot'.",
      level: "warning",
      suggestedStatus: "failed",
    };
  }

  return {
    title: "Error durante el proceso automático",
    message: raw
      ? `El sistema recibió un fallo al procesar la operación: "${raw.slice(0, 180)}". Revisa el pedido y edita el estado o reintenta.`
      : "Ocurrió un problema inesperado durante el proceso automático. Revisa el pedido y reintenta.",
    level: "error",
    suggestedStatus: "failed",
  };
}

export async function logBotEvent(params: {
  source: BotLogSource;
  level: BotLogLevel;
  title: string;
  message: string;
  orderId?: string | null;
  orderCode?: string | null;
  pinId?: string | null;
  playerId?: string | null;
  rawDetail?: string | null;
}): Promise<void> {
  try {
    const admin = getSupabaseAdminClient();
    await admin.from("bot_live_logs" as never).insert({
      source: params.source,
      level: params.level,
      order_id: params.orderId || null,
      order_code: params.orderCode || null,
      pin_id: params.pinId || null,
      player_id: params.playerId || null,
      title: params.title.slice(0, 140),
      message: params.message.slice(0, 500),
      raw_detail: params.rawDetail ? params.rawDetail.slice(0, 1000) : null,
    } as never);
  } catch {
    // Nunca romper el flujo principal por error de log
  }
}

export function getPinWorkerSecret(): string {
  return (
    process.env.PIN_WORKER_SECRET?.trim() ||
    process.env.API_ENCRYPTION_SECRET?.trim() ||
    ""
  );
}

/**
 * Verifica firma HMAC-SHA256 enviada por el Worker Canjeador de redeempins.com.
 * Headers: X-Worker-Timestamp (unix seg) + X-Worker-Signature (hex HMAC de `${ts}.${rawBody}`).
 */
export function verifyWorkerHmac(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null
): boolean {
  const secret = getPinWorkerSecret();
  if (!secret || !timestampHeader || !signatureHeader) return false;

  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) return false;
  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - ts);
  if (ageSec > 300) return false; // Ventana anti-replay de 5 minutos

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestampHeader}.${rawBody}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
