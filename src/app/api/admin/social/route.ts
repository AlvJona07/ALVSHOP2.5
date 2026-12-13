import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("social");
    const { data } = await supabase.from("social_links").select("*").order("sort_order");
    return NextResponse.json({ links: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("social");
    const body = await req.json();
    if (!isSafeHttpUrl(body.url)) {
      return NextResponse.json(
        { error: "Solo se permiten enlaces externos http:// o https://" },
        { status: 400 }
      );
    }
    if (body.icon_url && !isSafeHttpUrl(body.icon_url)) {
      return NextResponse.json({ error: "URL de icono no válida." }, { status: 400 });
    }

    const { error } = await supabase.from("social_links").insert({
      label: sanitizePlainText(body.label, 40),
      icon_url: body.icon_url || null,
      url: body.url.trim(),
      sort_order: Number(body.sort_order || 0),
      is_active: true,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await cacheInvalidate("alv:bootstrap:v1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("social");
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      await supabase.from("social_links").delete().eq("id", id);
      await cacheInvalidate("alv:bootstrap:v1");
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
