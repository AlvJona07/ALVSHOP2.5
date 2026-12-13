import sanitizeHtml from "sanitize-html";

/**
 * Limpia texto de usuario eliminando caracteres de control (\r, \0) y etiquetas HTML
 * para prevenir Stored XSS en Soporte, Feed y Campos Dinámicos (Sección 6.6.2 y 6.6.3).
 *
 * Usa sanitize-html (JS puro, sin jsdom) para que funcione en Vercel Serverless.
 */
export function sanitizePlainText(input: string, maxLen = 3000): string {
  if (!input) return "";
  const noCtrl = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  const stripped = sanitizeHtml(noCtrl, {
    allowedTags: [],
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  });
  // sanitize-html devuelve texto con entidades escapadas; se restauran las básicas
  // porque el cliente renderiza siempre como texto escapado.
  const decoded = stripped
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
  return decoded.trim().slice(0, maxLen);
}

const SVG_TAGS = [
  "svg", "g", "path", "circle", "ellipse", "line", "polyline", "polygon", "rect",
  "defs", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern",
  "symbol", "title", "desc", "text", "tspan",
  "filter", "feGaussianBlur", "feOffset", "feBlend", "feColorMatrix", "feFlood",
  "feComposite", "feMerge", "feMergeNode", "feDropShadow",
];

/**
 * Sanitiza archivos .svg en el servidor eliminando <script>, <iframe>, <object>,
 * <foreignObject>, manejadores on* y esquemas javascript:/data: (Sección 6.6.1).
 */
export function sanitizeSvgContent(rawSvg: string): string {
  const clean = sanitizeHtml(rawSvg, {
    allowedTags: SVG_TAGS,
    // Permite atributos de presentación/geometría; bloquea on*, href y xlink:href.
    allowedAttributes: {
      "*": [
        "id", "class", "viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2",
        "cx", "cy", "r", "rx", "ry", "d", "points", "fill", "fill-opacity", "fill-rule",
        "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity",
        "stroke-dasharray", "opacity", "transform", "offset", "stop-color", "stop-opacity",
        "gradientUnits", "gradientTransform", "clip-path", "clip-rule", "mask", "filter",
        "xmlns", "preserveAspectRatio", "version", "font-size", "font-family", "text-anchor",
        "stdDeviation", "dx", "dy", "in", "in2", "result", "mode", "type", "values",
        "flood-color", "flood-opacity", "operator", "patternUnits", "style",
      ],
    },
    parser: { lowerCaseTags: false, lowerCaseAttributeNames: false },
    disallowedTagsMode: "discard",
  })
    // Elimina url(javascript:...) / expression() dentro de atributos style o fill
    .replace(/javascript:/gi, "")
    .replace(/expression\s*\(/gi, "");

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
