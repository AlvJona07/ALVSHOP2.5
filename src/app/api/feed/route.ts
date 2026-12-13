import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheGet, cacheInvalidate, cacheSet, checkRateLimit } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";
import { countWords } from "@/lib/utils";
import { sendPushToAdmins } from "@/lib/push/webpush";

export async function GET() {
  const { user } = await getAuthenticatedContext();
  const admin = getSupabaseAdminClient();

  let baseFeed = await cacheGet<{
    stories: unknown[];
    posts: {
      id: string;
      author_id: string;
      kind: string;
      image_url: string | null;
      caption: string;
      likes_count: number;
      comments_count: number;
      created_at: string;
    }[];
  }>("alv:feed:public:v1");

  if (!baseFeed) {
    const nowIso = new Date().toISOString();
    const [storiesRes, postsRes] = await Promise.all([
      admin
        .from("stories")
        .select("id, author_id, media_url, caption, created_at")
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(20),
      admin
        .from("feed_posts")
        .select("id, author_id, kind, image_url, caption, likes_count, comments_count, created_at")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    baseFeed = {
      stories: storiesRes.data || [],
      posts: postsRes.data || [],
    };
    await cacheSet("alv:feed:public:v1", baseFeed, 30);
  }

  const postIds = baseFeed.posts.map((p) => p.id);

  // Obtiene autores desde la vista pública segura public_profiles (sin datos sensibles)
  const authorIds = new Set<string>();
  (baseFeed.stories as { author_id: string }[]).forEach((s) => authorIds.add(s.author_id));
  baseFeed.posts.forEach((p) => authorIds.add(p.author_id));

  const [commentsRes, myLikesRes] = await Promise.all([
    postIds.length
      ? admin
          .from("feed_comments")
          .select("id, post_id, user_id, body, created_at")
          .in("post_id", postIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    user && postIds.length
      ? admin
          .from("feed_likes")
          .select("post_id")
          .eq("user_id", user.id)
          .in("post_id", postIds)
      : Promise.resolve({ data: [] }),
  ]);

  (commentsRes.data || []).forEach((c) => authorIds.add(c.user_id));

  const { data: pubProfiles } = authorIds.size
    ? await admin
        .from("public_profiles")
        .select("id, display_name, nickname, avatar_url, role")
        .in("id", Array.from(authorIds))
    : { data: [] };

  const profileMap = new Map(
    (pubProfiles || []).map((p) => [
      p.id!,
      {
        id: p.id!,
        display_name: p.display_name || "Usuario",
        nickname: p.nickname ? String(p.nickname) : null,
        avatar_url: p.avatar_url,
        role: p.role || "user",
      },
    ])
  );

  const likedSet = new Set((myLikesRes.data || []).map((l) => l.post_id));

  // Ordenar Historias dando protagonismo primero al Admin Principal
  const enrichedStories = (baseFeed.stories as {
    id: string;
    author_id: string;
    media_url: string;
    caption: string | null;
    created_at: string;
  }[])
    .map((s) => ({
      ...s,
      author: profileMap.get(s.author_id) || {
        id: s.author_id,
        display_name: "Admin",
        nickname: null,
        avatar_url: null,
        role: "admin_principal",
      },
    }))
    .sort((a, b) =>
      a.author.role === "admin_principal" && b.author.role !== "admin_principal" ? -1 : 0
    );

  const commentsByPost = new Map<string, unknown[]>();
  for (const c of commentsRes.data || []) {
    const arr = commentsByPost.get(c.post_id) || [];
    arr.push({
      id: c.id,
      body: c.body,
      created_at: c.created_at,
      author: profileMap.get(c.user_id) || {
        display_name: "Usuario",
        nickname: null,
        role: "user",
      },
    });
    commentsByPost.set(c.post_id, arr);
  }

  const enrichedPosts = baseFeed.posts.map((p) => ({
    ...p,
    liked_by_me: likedSet.has(p.id),
    author: profileMap.get(p.author_id) || {
      id: p.author_id,
      display_name: "Usuario",
      nickname: null,
      avatar_url: null,
      role: "user",
    },
    comments: commentsByPost.get(p.id) || [],
  }));

  return NextResponse.json({ stories: enrichedStories, posts: enrichedPosts });
}

const CreatePostSchema = z.object({
  imageUrl: z.string().max(600).nullable().optional(),
  caption: z.string().max(3000),
});

export async function POST(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para publicar." }, { status: 401 });
  }
  if (!profile.nickname) {
    return NextResponse.json(
      { error: "Configura tu Nickname único en tu Perfil antes de publicar." },
      { status: 400 }
    );
  }

  const rl = await checkRateLimit("social_action", user.id);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiadas acciones seguidas. Espera un momento." }, { status: 429 });
  }

  let body: z.infer<typeof CreatePostSchema>;
  try {
    body = CreatePostSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos de publicación inválidos." }, { status: 400 });
  }

  if (body.imageUrl && !isSafeHttpUrl(body.imageUrl)) {
    return NextResponse.json({ error: "URL de imagen no válida." }, { status: 400 });
  }

  const cleanCaption = sanitizePlainText(body.caption, 3000);
  if (countWords(cleanCaption) > 250) {
    return NextResponse.json(
      { error: "La descripción excede el máximo de 250 palabras." },
      { status: 400 }
    );
  }
  if (!body.imageUrl && !cleanCaption) {
    return NextResponse.json(
      { error: "Agrega una imagen o texto a tu publicación." },
      { status: 400 }
    );
  }

  const { error } = await supabase.from("feed_posts").insert({
    author_id: user.id,
    image_url: body.imageUrl || null,
    caption: cleanCaption,
  });

  if (error) {
    return NextResponse.json(
      { error: "No se pudo registrar la publicación." },
      { status: 400 }
    );
  }

  void sendPushToAdmins("feed", {
    title: "Nueva Publicación en Feed",
    body: `@${profile.nickname} envió una nueva publicación a la cola de moderación.`,
    url: "/admin/feed",
  });

  await cacheInvalidate("alv:feed:public:v1");
  return NextResponse.json({ ok: true });
}
