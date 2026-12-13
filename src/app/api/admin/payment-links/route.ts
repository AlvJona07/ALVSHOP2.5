import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { isSafeHttpUrl } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("payment_links");
    const { data } = await supabase
      .from("payment_links_pool")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150);
    return NextResponse.json({ links: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("payment_links");
    const { urls, amount, currency_code } = await req.json();
    const validUrls = (Array.isArray(urls) ? urls : []).filter(
      (u) => typeof u === "string" && isSafeHttpUrl(u) && u.startsWith("https://")
    );
    if (!validUrls.length) {
      return NextResponse.json({ error: "Sin URLs https:// válidas." }, { status: 400 });
    }
    const rows = validUrls.map((url: string) => ({
      url: url.trim(),
      amount: Math.max(0.01, Number(amount || 1)),
      currency_code: String(currency_code || "USD").toUpperCase(),
    }));
    const { error } = await supabase.from("payment_links_pool").insert(rows);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("payment_links");
    const id = req.nextUrl.searchParams.get("id");
    if (id) await supabase.from("payment_links_pool").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
