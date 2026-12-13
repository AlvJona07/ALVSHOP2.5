import DOMPurify from "isomorphic-dompurify";

/**
 * Limpia texto de usuario eliminando caracteres de control (\r, \0) y etiquetas HTML
 * para prevenir Stored XSS en Soporte, Feed y Campos Dinámicos (Sección 6.6.2 y 6.6.3).
 */
export function sanitizePlainText(input: string, maxLen = 3000): string {
  if (!input) return "";
  const noCtrl = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  const stripped = DOMPurify.sanitize(noCtrl, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  });
  return stripped.trim().slice(0, maxLen);
}

/**
 * Sanitiza archivos .svg en el servidor eliminando <script>, <iframe>, <object>,
 * <foreignObject>, manejadores on* y esquemas javascript:/data: (Sección 6.6.1).
 */
export function sanitizeSvgContent(rawSvg: string): string {
  const clean = DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [
      "script",
      "iframe",
      "object",
      "embed",
      "foreignObject",
      "audio",
      "video",
      "link",
      "style",
    ],
    FORBID_ATTR: [
      "onload",
      "onerror",
      "onclick",
      "onmouseover",
      "onfocus",
      "onmouseenter",
      "xlink:href",
      "href",
    ],
  });

  if (!clean || !clean.toLowerCase().includes("<svg")) {
    throw new Error("El archivo SVG no superó la validación de seguridad.");
  }
  return clean;
}

/**
 * Valida URLs externas permitiendo únicamente http:// y https:// (bloquea javascript:, data:, file:).
 */
export function isSafeHttpUrl(candidate?: string | null): boolean {
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
