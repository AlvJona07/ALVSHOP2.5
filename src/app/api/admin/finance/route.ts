import { NextResponse, type NextRequest } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { cacheInvalidate } from "@/lib/redis/store";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("finance");
    const [curRes, pmRes] = await Promise.all([
      supabase.from("currencies").select("*").order("sort_order"),
      supabase.from("payment_methods").select("*").order("sort_order"),
    ]);
    return NextResponse.json({
      currencies: curRes.data || [],
      paymentMethods: pmRes.data || [],
    });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("finance"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();

  if (body.entity === "currency") {
    const { error } = await supabase.from("currencies").upsert({
      code: String(body.code || "")
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 5),
      name: sanitizePlainText(body.name, 60),
      symbol: sanitizePlainText(body.symbol || "$", 8),
      rate_to_usd: Math.max(0.0001, Number(body.rate_to_usd || 1)),
      decimals: Math.min(4, Math.max(0, Number(body.decimals ?? 2))),
      is_active: body.is_active !== false,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:bootstrap:v1");
    return NextResponse.json({ ok: true });
  }

  if (body.entity === "method") {
    if (body.qr_image_url && !isSafeHttpUrl(body.qr_image_url)) {
      return NextResponse.json({ error: "URL de imagen QR inválida." }, { status: 400 });
    }
    const payload = {
      name: sanitizePlainText(body.name, 80),
      kind: (body.kind === "binance_pay" ? "binance_pay" : "manual") as "binance_pay" | "manual",
      currency_code: String(body.currency_code || "USD").toUpperCase(),
      instructions: body.instructions ? sanitizePlainText(body.instructions, 2000) : null,
      account_details: body.account_details || {},
      binance_pay_id: body.binance_pay_id ? sanitizePlainText(body.binance_pay_id, 60) : null,
      binance_email: body.binance_email ? sanitizePlainText(body.binance_email, 120) : null,
      qr_image_url: body.qr_image_url || null,
      auto_verify: body.kind === "binance_pay",
      is_active: body.is_active !== false,
    };

    const { error } = body.id
      ? await supabase.from("payment_methods").update(payload).eq("id", body.id)
      : await supabase.from("payment_methods").insert(payload);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await cacheInvalidate("alv:bootstrap:v1");
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Entidad desconocida." }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase } = await requireAdminContext("finance");
    const methodId = req.nextUrl.searchParams.get("methodId");
    if (methodId) {
      await supabase.from("payment_methods").delete().eq("id", methodId);
      await cacheInvalidate("alv:bootstrap:v1");
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
