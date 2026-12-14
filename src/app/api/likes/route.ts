import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { sendPushToAdmins, sendPushToUser } from "@/lib/push/webpush";
import { getHexzApiKey, getHexzLikesOptions } from "@/lib/integrations/hexz";
import { dispatchOrderToSupplier } from "@/lib/integrations/dispatch";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const [{ data }, hexzKey] = await Promise.all([
    supabase
      .from("likes_packages")
      .select("*")
      .eq("is_active", true)
      .order("sort_order"),
    getHexzApiKey().catch(() => null),
  ]);

  let hexzOptions = null;
  if (hexzKey) {
    try {
      const opts = await getHexzLikesOptions(false);
      hexzOptions = {
        available: opts.available,
        min_quantity: opts.min_quantity,
        max_quantity: opts.max_quantity,
        step: opts.step,
        daily_estimate: opts.daily_estimate,
        regions: opts.regions,
      };
    } catch {
      // ignore
    }
  }

  return NextResponse.json({ packages: data || [], hexzOptions });
}

const BuyLikesSchema = z.object({
  packageId: z.string().uuid(),
  uid: z.string().regex(/^[0-9]{6,16}$/),
  region: z.string().min(2).max(8),
});

export async function POST(req: NextRequest) {
  const { user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 });
  }

  let body: z.infer<typeof BuyLikesSchema>;
  try {
    body = BuyLikesSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "UID o paquete inválido." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const { data: pkg } = await admin
    .from("likes_packages")
    .select("*")
    .eq("id", body.packageId)
    .eq("is_active", true)
    .maybeSingle();

  if (!pkg) {
    return NextResponse.json({ error: "Paquete de Likes no disponible." }, { status: 404 });
  }

  const price = Number(pkg.price_usd);
  const { data: wallet } = await admin
    .from("wallets")
    .select("balance")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!wallet || Number(wallet.balance) < price) {
    return NextResponse.json({ error: "Saldo insuficiente en billetera." }, { status: 400 });
  }

  // Deducción atómica y registro de orden de Likes
  const newBalance = Number((Number(wallet.balance) - price).toFixed(4));
  const { error: wErr } = await admin
    .from("wallets")
    .update({ balance: newBalance })
    .eq("user_id", user.id)
    .gte("balance", price);

  if (wErr) {
    return NextResponse.json({ error: "No se pudo debitar el saldo." }, { status: 409 });
  }

  const { data: order, error: oErr } = await admin
    .from("orders")
    .insert({
      user_id: user.id,
      item_snapshot: {
        name: `Likes Free Fire · ${pkg.name} (+${pkg.likes_amount})`,
        path: ["Likes Free Fire", pkg.name],
        external_provider: "hexz_likes",
        likes_amount: pkg.likes_amount,
      },
      quantity: 1,
      currency_code: "USDT",
      exchange_rate: 1,
      unit_price_usd: price,
      subtotal_amount: price,
      discount_amount: 0,
      applied_rank: profile.rank,
      net_paid_amount: price,
      net_paid_local: price,
      payment_kind: "wallet",
      custom_field_values: { player_id: body.uid, region: body.region },
      status: "processing",
      paid_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (oErr || !order) {
    return NextResponse.json({ error: "Error al crear orden de Likes." }, { status: 500 });
  }

  await admin.from("wallet_transactions").insert({
    user_id: user.id,
    type: "purchase",
    amount: -price,
    balance_after: newBalance,
    status: "credited",
    order_id: order.id,
    reference: order.id,
    description: `Likes Free Fire (+${pkg.likes_amount}) UID ${body.uid}`,
  });

  await dispatchOrderToSupplier(order.id);

  await Promise.allSettled([
    sendPushToUser(user.id, {
      title: "Pago Confirmado",
      body: `Tu paquete de +${pkg.likes_amount} Likes Free Fire está en proceso.`,
      url: "/perfil?tab=billetera",
    }),
    sendPushToAdmins("orders", {
      title: "Pedido Nuevo · Likes Free Fire",
      body: `+${pkg.likes_amount} Likes para UID ${body.uid} (${body.region})`,
      url: "/admin/pedidos",
    }),
  ]);

  return NextResponse.json({ orderId: order.id });
}
