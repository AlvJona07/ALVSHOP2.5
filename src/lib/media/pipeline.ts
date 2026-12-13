import sharp from "sharp";
import { sanitizeSvgContent } from "@/lib/security/sanitize";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export type DetectedImageKind = "png" | "jpeg" | "svg";

/**
 * Validación estricta de Firma Binaria (Magic Bytes) en el servidor (Sección 6.6.1).
 * Jamás confía únicamente en la extensión o el header Content-Type.
 */
export function detectImageMagicBytes(buf: Buffer): DetectedImageKind | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }

  // SVG: XML/SVG textual al inicio
  const head = buf.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return "svg";
  }

  return null;
}

/**
 * Procesa cualquier imagen subida antes de guardarla en Supabase Storage:
 * - PNG/JPG -> re-codifica con Sharp a WebP limpio (máx 1920x1920px), eliminando
 *   100% de metadatos EXIF, GPS, XMP e ICC y previniendo Decompression Bombs.
 * - SVG -> sanitiza con DOMPurify eliminando <script>, <iframe> y eventos on*.
 */
export async function processAndSanitizeImage(
  rawBuffer: Buffer,
  options: { allowSvg: boolean }
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  if (rawBuffer.length === 0 || rawBuffer.length > MAX_BYTES) {
    throw new Error("El archivo excede el peso máximo permitido de 5 MB.");
  }

  const kind = detectImageMagicBytes(rawBuffer);
  if (!kind) {
    throw new Error("Formato binario no válido. Solo se admiten archivos reales PNG, JPG o SVG.");
  }

  if (kind === "svg") {
    if (!options.allowSvg) {
      throw new Error("Los archivos SVG no están permitidos para comprobantes privados.");
    }
    const cleanSvg = sanitizeSvgContent(rawBuffer.toString("utf8"));
    return {
      buffer: Buffer.from(cleanSvg, "utf8"),
      mimeType: "image/svg+xml",
      ext: "svg",
    };
  }

  // Re-codificación limpia en servidor con Sharp (sin EXIF/GPS/XMP/ICC)
  const cleanWebp = await sharp(rawBuffer, {
    limitInputPixels: 36_000_000, // Bloquea Decompression Bombs
    failOn: "error",
  })
    .rotate() // Respeta orientación visual antes de descartar EXIF
    .resize(1920, 1920, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 86 })
    .toBuffer();

  return {
    buffer: cleanWebp,
    mimeType: "image/webp",
    ext: "webp",
  };
}
