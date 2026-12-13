import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToUser } from "@/lib/push/webpush";
import { cacheInvalidate } from "@/lib/redis/store";

export async function GET(req: NextRequest) {
  try {
    await requireAdminContext("orders");
    const status = req.nextUrl.searchParams.get("status") || "new";
    const admin = getSupabaseAdminClient();
    const { data } = await admin
      .from("orders")
      .select(
        "*, profiles!orders_user_id_fkey(full_name, email, whatsapp_country_code, whatsapp_number)"
      )
      .eq("status", status as "new" | "processing" | "completed" | "rejected")
      .order("created_at", { ascending: false })
      .limit(100);

    return NextResponse.json({ orders: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

const UpdateOrderSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["processing", "completed", "rejected"]),
  reason: z.string().max(500).optional(),
  deliveryMessage: z.string().max(2000).optional(),
});

export async function PATCH(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("orders"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof UpdateOrderSchema>;
  try {
    body = UpdateOrderSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: body.orderId,
    p_status: body.status,
    p_reason: body.reason ? sanitizePlainText(body.reason, 500) : undefined,
    p_delivery_message: body.deliveryMessage
      ? sanitizePlainText(body.deliveryMessage, 2000)
      : undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { order_id: string; user_id: string; status: string };
  await cacheInvalidate("alv:catalog:base:v1");

  // Matriz 3.2 Notificaciones Push al Cliente dueño del pedido
  if (resObj.status === "processing") {
    void sendPushToUser(resObj.user_id, {
      title: "Pago Confirmado",
      body: "Tu pago fue verificado y tu pedido pasó a fase Procesando.",
      url: "/perfil?tab=billetera",
    });
  } else if (resObj.status === "completed") {
    void sendPushToUser(resObj.user_id, {
      title: "Pedido Completado",
      body: "Tu compra fue entregada y marcada como Finalizada.",
      url: "/perfil?tab=billetera",
    });
  }

  return NextResponse.json(resObj);
}
