import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const perms = Array.isArray(profile.admin_permissions)
    ? (profile.admin_permissions as string[])
    : [];
  const isAdmin =
    profile.role === "admin_principal" ||
    (profile.role === "admin_secundario" && perms.includes("orders"));

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.rpc("svc_get_order_delivery", {
    p_order_id: id,
    p_user_id: user.id,
    p_is_admin: isAdmin,
  });

  if (error || !data || data.length === 0) {
    return NextResponse.json(
      { error: "No se encontraron credenciales asignadas a este pedido." },
      { status: 404 }
    );
  }

  const credentials = data.map((row) => ({
    account_login: row.account_login,
    password: decryptSecret(row.secret_cipher),
    profile_name: row.profile_name,
    pin: row.pin_cipher ? decryptSecret(row.pin_cipher) : null,
    expires_on: row.expires_on,
  }));

  return NextResponse.json({ credentials });
}
