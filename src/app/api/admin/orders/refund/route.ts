import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToUser } from "@/lib/push/webpush";

const RefundSchema = z.object({
  orderId: z.string().uuid(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => Number(v))
    .refine((v) => Number.isFinite(v) && v > 0),
  reason: z.string().min(2).max(300),
});

export async function POST(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof RefundSchema>;
  try {
    body = RefundSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Monto o motivo inválido." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("admin_refund_order", {
    p_order_id: body.orderId,
    p_amount: Number(body.amount.toFixed(2)),
    p_reason: sanitizePlainText(body.reason, 300),
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { user_id: string; refunded: number };
  void sendPushToUser(resObj.user_id, {
    title: "Reembolso Acreditado",
    body: `Se acreditaron $${Number(resObj.refunded).toFixed(2)} USD a tu billetera.`,
    url: "/perfil?tab=billetera",
  });

  return NextResponse.json(resObj);
}
