import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("coupons");
    const { data } = await supabase
      .from("coupons")
      .select("*")
      .order("created_at", { ascending: false });
    return NextResponse.json({ coupons: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  let supabase;
  let userId: string;
  try {
    const ctx = await requireAdminContext("coupons");
    supabase = ctx.supabase;
    userId = ctx.user!.id;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  const { error } = await supabase.from("coupons").insert({
    code: String(body.code || "")
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 32),
    description: body.description ? sanitizePlainText(body.description, 200) : null,
    discount_percent: body.discount_percent ? Number(body.discount_percent) : null,
    grants_rank: body.grants_rank || null,
    rank_duration_type: body.rank_duration_type || null,
    rank_duration_days: body.rank_duration_days ? Number(body.rank_duration_days) : null,
    valid_until: body.valid_until || null,
    max_uses_global: body.max_uses_global ? Number(body.max_uses_global) : null,
    max_uses_per_user: Math.max(1, Number(body.max_uses_per_user || 1)),
    created_by: userId,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("coupons");
    const { id, is_active } = await req.json();
    await supabase.from("coupons").update({ is_active: Boolean(is_active) }).eq("id", id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("coupons");
    const id = req.nextUrl.searchParams.get("id");
    if (id) await supabase.from("coupons").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
