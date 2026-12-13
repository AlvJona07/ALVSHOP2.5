import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Emite URLs firmadas de corta duración (120 segundos) para el Bucket Privado
 * tras validar titularidad estricta (prevención IDOR) o permiso administrativo (Sección 6.6.1).
 */
export async function GET(req: NextRequest) {
  const { user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const path = req.nextUrl.searchParams.get("path") || "";
  if (!path || path.includes("..")) {
    return NextResponse.json({ error: "Ruta de comprobante inválida." }, { status: 400 });
  }

  const isOwner = path.startsWith(`${user.id}/`);
  const perms = Array.isArray(profile.admin_permissions)
    ? (profile.admin_permissions as string[])
    : [];
  const isAuthorizedAdmin =
    profile.role === "admin_principal" ||
    (profile.role === "admin_secundario" &&
      (perms.includes("orders") || perms.includes("wallet")));

  if (!isOwner && !isAuthorizedAdmin) {
    return NextResponse.json({ error: "Acceso denegado al comprobante." }, { status: 403 });
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from("private-receipts")
    .createSignedUrl(path, 120);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Comprobante no encontrado." }, { status: 404 });
  }

  return NextResponse.json({ signedUrl: data.signedUrl });
}
