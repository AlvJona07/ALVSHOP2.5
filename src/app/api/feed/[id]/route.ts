import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { cacheInvalidate } from "@/lib/redis/store";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { error } = await supabase.from("feed_posts").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: "No autorizado para eliminar esta publicación." }, { status: 403 });
  }

  await cacheInvalidate("alv:feed:public:v1");
  return NextResponse.json({ ok: true });
}
