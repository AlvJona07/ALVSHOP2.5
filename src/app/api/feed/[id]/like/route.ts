import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate, checkRateLimit } from "@/lib/redis/store";
import { sendPushToAdmins } from "@/lib/push/webpush";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await params;
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para interactuar." }, { status: 401 });
  }

  const rl = await checkRateLimit("social_action", user.id);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiados likes por minuto." }, { status: 429 });
  }

  const { data: existing } = await supabase
    .from("feed_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    await supabase.from("feed_likes").delete().eq("post_id", postId).eq("user_id", user.id);
  } else {
    const { error } = await supabase
      .from("feed_likes")
      .insert({ post_id: postId, user_id: user.id });

    if (!error) {
      // Auditoría Push exclusiva para Administradores (Sección 3.2)
      const admin = getSupabaseAdminClient();
      const { data: post } = await admin
        .from("feed_posts")
        .select("author_id")
        .eq("id", postId)
        .maybeSingle();
      const { data: author } = post
        ? await admin
            .from("profiles")
            .select("nickname, full_name")
            .eq("id", post.author_id)
            .maybeSingle()
        : { data: null };

      const actorName = String(profile.nickname || profile.full_name);
      const authorName = String(author?.nickname || author?.full_name || "un usuario");

      void sendPushToAdmins("feed", {
        title: 'Nuevo "Me Gusta"',
        body: `El usuario ${actorName} le dio like a la publicación de ${authorName}.`,
        url: "/comunidad",
      });
    }
  }

  await cacheInvalidate("alv:feed:public:v1");
  return NextResponse.json({ ok: true });
}
