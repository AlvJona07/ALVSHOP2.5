import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  try {
    await requireAdminContext("feed");
    const admin = getSupabaseAdminClient();
    const nowIso = new Date().toISOString();

    const [pendingRes, storiesRes] = await Promise.all([
      admin
        .from("feed_posts")
        .select("*, profiles!feed_posts_author_id_fkey(full_name, nickname)")
        .eq("status", "pending")
        .order("created_at", { ascending: true }),
      admin
        .from("stories")
        .select("*")
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      pendingPosts: pendingRes.data || [],
      stories: storiesRes.data || [],
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  let supabase;
  let userId: string;
  try {
    const ctx = await requireAdminContext("feed");
    supabase = ctx.supabase;
    userId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const { mediaUrl, caption } = await req.json();
  if (!isSafeHttpUrl(mediaUrl)) {
    return NextResponse.json({ error: "URL de historia inválida." }, { status: 400 });
  }

  const { error } = await supabase.from("stories").insert({
    author_id: userId,
    media_url: mediaUrl,
    caption: caption ? sanitizePlainText(caption, 200) : null,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await cacheInvalidate("alv:feed:public:v1");
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("feed");
    const { postId, approve, reason } = await req.json();
    const { error } = await supabase.rpc("admin_moderate_post", {
      p_post_id: postId,
      p_approve: Boolean(approve),
      p_reason: reason ? sanitizePlainText(reason, 300) : undefined,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:feed:public:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("feed");
    const storyId = req.nextUrl.searchParams.get("storyId");
    if (storyId) {
      await supabase.from("stories").delete().eq("id", storyId);
      await cacheInvalidate("alv:feed:public:v1");
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
