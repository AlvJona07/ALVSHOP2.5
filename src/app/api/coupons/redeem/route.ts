import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/redis/store";
import { getClientIp, mapSafeBusinessError } from "@/lib/security/csrf";

const RedeemSchema = z.object({
  code: z.string().min(4).max(32),
  previewOnly: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para canjear códigos." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit("coupon_redeem", `${user.id}:${ip}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos de canje. Espera 10 minutos." },
      { status: 429 }
    );
  }

  let body: z.infer<typeof RedeemSchema>;
  try {
    body = RedeemSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Formato de código no válido." }, { status: 400 });
  }

  if (body.previewOnly) {
    const admin = getSupabaseAdminClient();
    const { data: coupon } = await admin
      .from("coupons")
      .select("discount_percent, grants_rank, is_active, valid_until, max_uses_global, uses_count")
      .ilike("code", body.code.trim())
      .maybeSingle();

    if (
      !coupon ||
      !coupon.is_active ||
      (coupon.valid_until && new Date(coupon.valid_until).getTime() <= Date.now()) ||
      (coupon.max_uses_global !== null && coupon.uses_count >= coupon.max_uses_global)
    ) {
      return NextResponse.json({ error: "Cupón inválido o expirado." }, { status: 400 });
    }

    return NextResponse.json({
      discount_percent: coupon.discount_percent,
      grants_rank: coupon.grants_rank,
    });
  }

  const { data, error } = await supabase.rpc("redeem_code", {
    p_code: body.code.trim(),
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error, "No fue posible canjear este código.");
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  return NextResponse.json(data);
}
