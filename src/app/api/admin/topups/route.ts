import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToUser } from "@/lib/push/webpush";

export async function GET(req: NextRequest) {
  try {
    await requireAdminContext("wallet");
    const status = (req.nextUrl.searchParams.get("status") || "pending") as
      | "pending"
      | "credited"
      | "rejected";
    const admin = getSupabaseAdminClient();
    const { data } = await admin
      .from("wallet_topup_requests")
      .select(
        "*, profiles!wallet_topup_requests_user_id_fkey(full_name, email), payment_methods(name)"
      )
      .eq("status", status)
      .order("created_at", { ascending: false })
      .limit(100);

    return NextResponse.json({ topups: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

const ReviewTopupSchema = z.object({
  topupId: z.string().uuid(),
  approve: z.boolean(),
  reason: z.string().max(500).optional(),
});

export async function PATCH(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("wallet"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof ReviewTopupSchema>;
  try {
    body = ReviewTopupSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("admin_review_topup", {
    p_topup_id: body.topupId,
    p_approve: body.approve,
    p_reason: body.reason ? sanitizePlainText(body.reason, 500) : undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const resObj = data as { topup_id: string; user_id: string; status: string };
  if (resObj.status === "credited") {
    void sendPushToUser(resObj.user_id, {
      title: "Recarga de Saldo Acreditada",
      body: "Tu depósito fue verificado y el saldo ya está disponible en tu billetera ALV SHOP.",
      url: "/perfil?tab=billetera",
    });
  }

  return NextResponse.json(resObj);
}
