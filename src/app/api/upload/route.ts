import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { processAndSanitizeImage } from "@/lib/media/pipeline";

const ALLOWED_FOLDERS = new Set([
  "general",
  "avatars",
  "feed",
  "catalog",
  "branding",
  "stories",
  "social",
  "payments",
  "topups",
  "orders",
]);

export async function POST(req: NextRequest) {
  try {
    const { user, profile } = await getAuthenticatedContext();
    if (!user || !profile || profile.is_guest) {
      return NextResponse.json(
        { error: "Inicia sesión para subir archivos." },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const bucketParam = String(formData.get("bucket") || "public");
    const folderRaw = String(formData.get("folder") || "general");
    const folder = ALLOWED_FOLDERS.has(folderRaw) ? folderRaw : "general";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Archivo no recibido." }, { status: 400 });
    }

    const isPublicBucket = bucketParam === "public";
    const isAdmin =
      profile.role === "admin_principal" || profile.role === "admin_secundario";

    // Solo administradores pueden subir archivos a carpetas administrativas o usar SVG
    const adminOnlyFolders = new Set(["catalog", "branding", "stories", "social", "payments"]);
    if (adminOnlyFolders.has(folder) && !isAdmin) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const rawBuffer = Buffer.from(arrayBuffer);

    const processed = await processAndSanitizeImage(rawBuffer, {
      allowSvg: isPublicBucket && isAdmin,
    });

    const storageBucket = isPublicBucket ? "public-assets" : "private-receipts";
    const objectPath = `${user.id}/${folder}/${crypto.randomUUID()}.${processed.ext}`;

    const admin = getSupabaseAdminClient();
    const { error: uploadError } = await admin.storage
      .from(storageBucket)
      .upload(objectPath, processed.buffer, {
        contentType: processed.mimeType,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: "No se pudo almacenar el archivo procesado." },
        { status: 500 }
      );
    }

    if (isPublicBucket) {
      const { data } = admin.storage.from(storageBucket).getPublicUrl(objectPath);
      return NextResponse.json({
        path: objectPath,
        publicUrl: data.publicUrl,
      });
    }

    return NextResponse.json({ path: objectPath });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Archivo rechazado por seguridad." },
      { status: 400 }
    );
  }
}
