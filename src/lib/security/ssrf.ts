import dns from "node:dns/promises";
import net from "node:net";

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((p) => Number(p));
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ipInt: number, base: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Verifica si una dirección IPv4 o IPv6 pertenece a rangos privados, loopback,
 * link-local o metadatos cloud (Sección 6.6.3).
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();

  if (clean.startsWith("::ffff:")) {
    const mappedV4 = clean.slice(7);
    if (net.isIPv4(mappedV4)) return isPrivateOrReservedIp(mappedV4);
  }

  if (net.isIPv4(clean)) {
    const n = ipv4ToInt(clean);
    return (
      inCidr4(n, "0.0.0.0", 8) ||
      inCidr4(n, "10.0.0.0", 8) ||
      inCidr4(n, "100.64.0.0", 10) ||
      inCidr4(n, "127.0.0.0", 8) ||
      inCidr4(n, "169.254.0.0", 16) || // incluye 169.254.169.254 metadata cloud
      inCidr4(n, "172.16.0.0", 12) ||
      inCidr4(n, "192.0.0.0", 24) ||
      inCidr4(n, "192.168.0.0", 16) ||
      inCidr4(n, "198.18.0.0", 15) ||
      inCidr4(n, "224.0.0.0", 4) ||
      inCidr4(n, "240.0.0.0", 4)
    );
  }

  if (net.isIPv6(clean)) {
    return (
      clean === "::1" ||
      clean === "::" ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") ||
      clean.startsWith("ff")
    );
  }

  return true;
}

/**
 * Resuelve el dominio de destino a sus IPs reales antes de abrir una conexión HTTP
 * y bloquea cualquier intento de SSRF hacia redes internas o metadatos cloud.
 */
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL externa con formato inválido.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Protocolo bloqueado: solo se admiten conexiones HTTP/HTTPS.");
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Destino interno bloqueado por protección Anti-SSRF.");
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Dirección IP privada o reservada bloqueada por Anti-SSRF.");
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error("No fue posible resolver el dominio externo.");
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("El dominio resuelve hacia una IP privada bloqueada por Anti-SSRF.");
    }
  }

  return parsed;
}

/**
 * Sanitiza un valor dinámico de cliente antes de inyectarlo en estructuras de objetos
 * (máximo 100 caracteres, sin \r, \n, \0).
 */
export function cleanDynamicVar(val: unknown): string {
  return String(val ?? "")
    .replace(/[\r\n\0\x00-\x1F\x7F]/g, "")
    .trim()
    .slice(0, 100);
}

/**
 * Rellena objetos nativos recursivamente sin interpolar nunca plantillas de texto crudas,
 * para serializar después con JSON.stringify() o URLSearchParams (Sección 6.6.3).
 */
export function buildSafeStructuredPayload(
  template: unknown,
  vars: Record<string, string>
): unknown {
  if (typeof template === "string") {
    const exactMatch = /^\{\{\s*([a-zA-Z0-9_]+)\s*\}\}$/.exec(template.trim());
    if (exactMatch) {
      return cleanDynamicVar(vars[exactMatch[1]] ?? "");
    }
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) =>
      cleanDynamicVar(vars[key] ?? "")
    );
  }
  if (Array.isArray(template)) {
    return template.map((item) => buildSafeStructuredPayload(item, vars));
  }
  if (template && typeof template === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(template)) {
      out[cleanDynamicVar(k)] = buildSafeStructuredPayload(v, vars);
    }
    return out;
  }
  return template;
}

/**
 * Petición HTTP externa blindada:
 * - Resolución DNS Anti-SSRF previa
 * - redirect: 'manual' (impide redirecciones 301/302 hacia IPs internas)
 * - Timeout estricto
 */
export async function safeExternalFetch(
  rawUrl: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const safeUrl = await assertSafeExternalUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs || 6000);

  try {
    const res = await fetch(safeUrl.toString(), {
      ...init,
      redirect: "manual",
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      throw new Error("Redirección HTTP externa bloqueada por política Anti-SSRF.");
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}
