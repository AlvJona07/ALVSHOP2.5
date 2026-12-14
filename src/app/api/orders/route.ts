import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushForOrderItem, sendPushToAdmins } from "@/lib/push/webpush";
import { dispatchOrderToSupplier } from "@/lib/integrations/dispatch";
import { cacheInvalidate } from "@/lib/redis/store";

const CreateOrderSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().int().min(1).max(10000),
  currency: z.string().regex(/^[A-Z]{3,5}$/),
  paymentKind: z.enum(["wallet", "binance_pay", "manual"]),
  paymentMethodId: z.string().uuid().nullable().optional(),
  couponCode: z.string().max(32).nullable().optional(),
  customFields: z.record(z.string(), z.string().max(100)).optional(),
  paymentReference: z.string().max(120).nullable().optional(),
  receiptPath: z.string().max(260).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para realizar pedidos." }, { status: 401 });
  }

  let body: z.infer<typeof CreateOrderSchema>;
  try {
    body = CreateOrderSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos de orden inválidos." }, { status: 400 });
  }

  // Sanitiza valores de campos personalizados (elimina \r, \n, \0 y HTML)
  const sanitizedFields: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.customFields || {})) {
    sanitizedFields[k] = sanitizePlainText(v, 100).replace(/[\r\n]/g, " ");
  }

  const { data, error } = await supabase.rpc("create_order", {
    p_item_id: body.itemId,
    p_quantity: body.quantity,
    p_currency: body.currency,
    p_payment_kind: body.paymentKind,
    p_payment_method_id: body.paymentMethodId ?? undefined,
    p_coupon_code: body.couponCode ?? undefined,
    p_custom_fields: sanitizedFields,
    p_payment_reference: body.paymentReference
      ? sanitizePlainText(body.paymentReference, 120)
      : undefined,
    p_receipt_path: body.receiptPath ?? undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error, "No se pudo registrar la orden.");
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const result = data as {
    order_id: string;
    order_code?: string;
    status: string;
    net_paid_amount: number;
    net_paid_local: number;
  };
  const orderLabel = result.order_code || `#${result.order_id.slice(0, 8)}`;

  await cacheInvalidate("alv:catalog:base:v1");

  // Matriz 3.2 de Notificaciones Push + Despacho automático a APIs de juegos/pines
  if (body.paymentKind === "wallet") {
    let finalStatus = result.status;
    if (result.status === "processing") {
      const dispatch = await dispatchOrderToSupplier(result.order_id);
      if (dispatch.completed) finalStatus = "completed";
    }

    await Promise.allSettled([
      sendPushForOrderItem({
        userId: user.id,
        itemId: body.itemId,
        orderId: result.order_id,
        orderCode: result.order_code,
        phase: finalStatus === "completed" ? "completed" : "paid",
        amountUsd: Number(result.net_paid_amount),
        url: "/perfil?tab=billetera",
      }),
      sendPushToAdmins(
        "orders",
        {
          title: `Nuevo Pedido Pagado · ${orderLabel}`,
          body: `Orden ${orderLabel} por $${Number(result.net_paid_amount).toFixed(2)} USD`,
          url: "/admin/pedidos",
          tag: `admin-order-${result.order_id}`,
        },
        "order_created"
      ),
    ]);

    return NextResponse.json({ ...result, status: finalStatus });
  } else {
    await sendPushToAdmins(
      "orders",
      {
        title: `Pedido Nuevo · ${orderLabel}`,
        body: `Nueva orden ${orderLabel} pendiente por verificación de pago.`,
        url: "/admin/pedidos",
        tag: `admin-order-${result.order_id}`,
      },
      "order_created"
    );
  }

  return NextResponse.json(result);
}
