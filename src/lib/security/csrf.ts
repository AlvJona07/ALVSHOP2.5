import { NextResponse, type NextRequest } from "next/server";

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

/**
 * Protección CSRF en operaciones con cookies HttpOnly (Sección 6.4.1):
 * Valida estrictamente Origin / Referer contra el host oficial de la aplicación.
 */
export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export function csrfForbiddenResponse() {
  return NextResponse.json(
    { error: "Solicitud rechazada por política de origen (CSRF)." },
    { status: 403 }
  );
}

/**
 * Intercepta errores nativos de PostgreSQL / RPC y devuelve mensajes seguros
 * sin filtrar nombres de tablas, columnas ni restricciones internas (Sección 6.2.3 Nivel 1).
 */
export function mapSafeBusinessError(err: unknown, fallback = "No se pudo procesar la operación."): {
  message: string;
  status: number;
} {
  const raw =
    err && typeof err === "object" && "message" in err
      ? String((err as { message?: unknown }).message || "")
      : String(err || "");

  if (raw.includes("AUTH_REQUIRED"))
    return { message: "Debes iniciar sesión para continuar.", status: 401 };
  if (raw.includes("ACCOUNT_SUSPENDED"))
    return { message: "Tu cuenta se encuentra suspendida.", status: 403 };
  if (raw.includes("FORBIDDEN"))
    return { message: "No tienes permisos para ejecutar esta acción.", status: 403 };
  if (raw.includes("MIN_TOPUP_1_USD"))
    return { message: "El monto mínimo obligatorio de recarga es $1.00 USD.", status: 400 };
  if (raw.includes("INSUFFICIENT_BALANCE"))
    return { message: "Saldo insuficiente en tu billetera.", status: 400 };
  if (raw.includes("OUT_OF_STOCK"))
    return { message: "Stock insuficiente para la cantidad solicitada.", status: 409 };
  if (raw.includes("COUPON_INVALID"))
    return { message: "El código ingresado no es válido, expiró o alcanzó su límite.", status: 400 };
  if (raw.includes("REFUND_EXCEEDS_NET_PAID"))
    return { message: "El reembolso no puede superar el monto neto pagado de la orden.", status: 400 };
  if (raw.includes("OTP_NOT_VERIFIED"))
    return { message: "Acción bloqueada: primero debe verificarse el código OTP del titular.", status: 403 };
  if (raw.includes("TX_ALREADY_REDEEMED"))
    return {
      message: "Este identificador de transacción ya fue validado y utilizado previamente. Operación denegada.",
      status: 409,
    };
  if (raw.includes("TX_INVALID_FORMAT"))
    return {
      message: "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
      status: 400,
    };
  if (raw.includes("NICKNAME_REQUIRED"))
    return { message: "Debes configurar un Nickname único para participar en la comunidad.", status: 400 };
  if (raw.includes("ALREADY_SHARED"))
    return { message: "Esta orden ya fue compartida en la comunidad.", status: 409 };
  if (raw.includes("TOO_MANY_PENDING") || raw.includes("TOO_MANY_OPEN_TICKETS"))
    return { message: "Has alcanzado el límite de solicitudes abiertas simultáneas.", status: 429 };
  if (raw.startsWith("FIELD_REQUIRED:"))
    return { message: `El campo ${raw.split(":")[1]} es obligatorio.`, status: 400 };
  if (raw.startsWith("FIELD_INVALID:"))
    return { message: `El formato del campo ${raw.split(":")[1]} no es válido.`, status: 400 };

  return { message: fallback, status: 400 };
}
