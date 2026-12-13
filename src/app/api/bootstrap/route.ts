import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cacheGet, cacheSet } from "@/lib/redis/store";

export async function GET() {
  const cached = await cacheGet<Record<string, unknown>>("alv:bootstrap:v1");
  if (cached) {
    return NextResponse.json(cached);
  }

  const supabase = await createSupabaseServerClient();
  const [brandingRes, curRes, pmRes, socialRes] = await Promise.all([
    supabase.from("branding_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("currencies")
      .select("code, name, symbol, rate_to_usd, decimals")
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("payment_methods")
      .select("*")
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("social_links")
      .select("id, label, icon_url, url")
      .eq("is_active", true)
      .order("sort_order"),
  ]);

  const payload = {
    branding: brandingRes.data || null,
    currencies: curRes.data || [],
    paymentMethods: pmRes.data || [],
    socialLinks: socialRes.data || [],
  };

  await cacheSet("alv:bootstrap:v1", payload, 120);
  return NextResponse.json(payload);
}
