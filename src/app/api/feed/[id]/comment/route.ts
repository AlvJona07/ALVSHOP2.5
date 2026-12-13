import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate, checkRateLimit } from "@/lib/redis/store";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToAdmins } from "@/lib/push/webpush";

const CommentSchema = z.object({
  body: z.string().min(1).max(1000),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await params;
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest || !profile.nickname) {
    return NextResponse.json(
      { error: "Configura tu Nickname para comentar en la comunidad." },
      { status: 401 }
    );
  }

  const rl = await checkRateLimit("social_action", user.id);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiados comentarios por minuto." }, { status: 429 });
  }

  let parsed: z.infer<typeof CommentSchema>;
  try {
    parsed = CommentSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Comentario inválido." }, { status: 400 });
  }

  const cleanBody = sanitizePlainText(parsed.body, 1000);
  if (!cleanBody) {
    return NextResponse.json({ error: "El comentario no puede estar vacío." }, { status: 400 });
  }

  const { error } = await supabase.from("feed_comments").insert({
    post_id: postId,
    user_id: user.id,
    body: cleanBody,
  });

  if (error) {
    return NextResponse.json({ error: "No se pudo publicar el comentario." }, { status: 400 });
  }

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
    title: "Nuevo Comentario",
    body: `El usuario ${actorName} comentó en la publicación de ${authorName}.`,
    url: "/comunidad",
  });

  await cacheInvalidate("alv:feed:public:v1");
  return NextResponse.json({ ok: true });
}
