import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { processAndSanitizeImage } from "@/lib/media/pipeline";
import { checkRateLimit } from "@/lib/redis/store";
import { extractBinanceReceiptFields } from "@/lib/binance/ocr";

export const maxDuration = 30;

const UNREADABLE_MSG =
  "No pudimos leer los datos con claridad. Por favor, sube una captura más nítida o ingresa el Transaction ID a mano.";

export async function POST(req: NextRequest) {
  const { user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para analizar comprobantes." }, { status: 401 });
  }

  // Rate limit compartido Nivel 1 (máx 6/min por usuario)
  const rl = await checkRateLimit("binance_verify", `ocr:${user.id}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos de lectura OCR. Espera unos segundos." },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const purpose = String(formData.get("purpose") || "order") === "topup" ? "topups" : "orders";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No se recibió ninguna imagen." }, { status: 400 });
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());

    // Validación binaria (Magic Bytes) + re-codificación Sharp sin EXIF
    const processed = await processAndSanitizeImage(rawBuffer, { allowSvg: false });

    // Guardar en bucket privado (private-receipts) para auditoría administrativa
    const objectPath = `${user.id}/${purpose}/${crypto.randomUUID()}.${processed.ext}`;
    const admin = getSupabaseAdminClient();
    await admin.storage.from("private-receipts").upload(objectPath, processed.buffer, {
      contentType: processed.mimeType,
      upsert: false,
    });

    // Extracción asistida por visión computacional (OCR)
    const extracted = await extractBinanceReceiptFields(processed.buffer);

    if (!extracted.transactionId) {
      return NextResponse.json(
        {
          error: UNREADABLE_MSG,
          receiptPath: objectPath,
          amount: extracted.amount,
          currency: extracted.currency,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      transactionId: extracted.transactionId,
      amount: extracted.amount,
      currency: extracted.currency || "USDT",
      receiptPath: objectPath,
    });
  } catch {
    return NextResponse.json({ error: UNREADABLE_MSG }, { status: 422 });
  }
}
