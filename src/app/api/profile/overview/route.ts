import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { syncProcessingSupplierOrders } from "@/lib/integrations/sync-orders";

export async function GET() {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ posts: [], transactions: [], orders: [] });
  }

  // Sincroniza automáticamente órdenes "processing" con el estado real del proveedor
  await syncProcessingSupplierOrders({ userId: user.id, maxOrders: 10 }).catch(() => {});

  const [postsRes, txRes, ordersRes] = await Promise.all([
    supabase
      .from("feed_posts")
      .select("id, image_url, caption, status, likes_count, comments_count, created_at")
      .eq("author_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("wallet_transactions")
      .select("id, type, amount, status, reference, description, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(80),
    supabase
      .from("orders")
      .select(
        "id, order_code, item_snapshot, quantity, net_paid_amount, payment_kind, status, delivery_message, rejection_reason, created_at" as never
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  return NextResponse.json({
    posts: postsRes.data || [],
    transactions: txRes.data || [],
    orders: ordersRes.data || [],
  });
}
