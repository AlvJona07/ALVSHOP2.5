import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sendPushToAdmins } from "@/lib/push/webpush";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("share_order_success", {
    p_order_id: id,
    p_caption: "¡Compra recibida con éxito en ALV SHOP!",
  });

  if (error) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  void sendPushToAdmins("feed", {
    title: "Nueva Publicación en Feed",
    body: `El usuario @${profile.nickname || profile.full_name} compartió una orden exitosa para moderación.`,
    url: "/admin/feed",
  });

  return NextResponse.json({ postId: data });
}
