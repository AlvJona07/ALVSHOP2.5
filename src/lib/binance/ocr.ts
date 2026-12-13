import sharp from "sharp";
import { createWorker } from "tesseract.js";

export interface BinanceOcrResult {
  transactionId: string | null;
  amount: string | null;
  currency: string | null;
  rawTextSnippet: string;
}

/**
 * Preprocesa la captura de pantalla de Binance Pay con Sharp (escala de grises,
 * normalización de contraste y nitidez) y extrae Transaction ID / Order ID,
 * monto y divisa con Tesseract.js.
 *
 * REGLA ANTI-SPOOFING: El OCR es exclusivamente un asistente de extracción visual.
 * Jamás acredita saldo ni aprueba pedidos por sí solo.
 */
export async function extractBinanceReceiptFields(
  cleanImageBuffer: Buffer
): Promise<BinanceOcrResult> {
  // Preprocesamiento optimizado para recibos móviles (fondo claro u oscuro)
  const meta = await sharp(cleanImageBuffer).metadata();
  const targetWidth = Math.min(Math.max(meta.width || 1000, 1100), 1800);

  const preprocessed = await sharp(cleanImageBuffer)
    .rotate()
    .resize({ width: targetWidth, withoutEnlargement: false })
    .grayscale()
    .normalize()
    .sharpen()
    .png()
    .toBuffer();

  const worker = await createWorker("eng");
  let text = "";
  try {
    const { data } = await worker.recognize(preprocessed);
    text = data.text || "";
  } finally {
    await worker.terminate();
  }

  return parseBinanceReceiptText(text);
}

/**
 * Extrae Order ID / Transaction ID, monto y divisa desde el texto OCR.
 */
export function parseBinanceReceiptText(rawText: string): BinanceOcrResult {
  const normalized = rawText.replace(/\r/g, "\n");

  // 1. Buscar Transaction ID formato P_XXXXXXXXXXXX (ej: P_A267VXHNZJ571113)
  let transactionId: string | null = null;
  const pCodeMatch = normalized.match(/\b(P_[A-Z0-9]{10,28})\b/i);
  if (pCodeMatch) {
    transactionId = pCodeMatch[1].toUpperCase();
  }

  // 2. Buscar Order ID / ID de orden / Transaction ID etiquetado (15-24 dígitos)
  if (!transactionId) {
    const labeledMatch = normalized.match(
      /(?:order\s*id|transaction\s*id|id\s*de\s*orden|id\s*de\s*transacci[oó]n|referencia)[^\dA-Z]{0,20}([0-9]{15,24})/i
    );
    if (labeledMatch) {
      transactionId = labeledMatch[1];
    }
  }

  // 3. Fallback: secuencia numérica larga típica de Binance Pay Order ID (16-22 dígitos)
  if (!transactionId) {
    const longDigits = normalized.match(/\b([0-9]{16,22})\b/);
    if (longDigits) {
      transactionId = longDigits[1];
    }
  }

  // 4. Extraer monto + divisa (ej: 12.50 USDT, -5 USDT, +10,25 USDT, USDT 10.00)
  let amount: string | null = null;
  let currency: string | null = null;

  const amountAfter = normalized.match(
    /[+-]?\s*([0-9]{1,6}(?:[.,][0-9]{1,4})?)\s*(USDT|USDC|BUSD|FDUSD|BTC|ETH|BNB)\b/i
  );
  const amountBefore = normalized.match(
    /\b(USDT|USDC|BUSD|FDUSD|BTC|ETH|BNB)\s*[+-]?\s*([0-9]{1,6}(?:[.,][0-9]{1,4})?)/i
  );

  if (amountAfter) {
    amount = amountAfter[1].replace(",", ".");
    currency = amountAfter[2].toUpperCase();
  } else if (amountBefore) {
    currency = amountBefore[1].toUpperCase();
    amount = amountBefore[2].replace(",", ".");
  }

  return {
    transactionId,
    amount,
    currency,
    rawTextSnippet: normalized.replace(/\s+/g, " ").trim().slice(0, 220),
  };
}
