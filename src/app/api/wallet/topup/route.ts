import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sendPushToAdmins } from "@/lib/push/webpush";

const TopupSchema = z.object({
  paymentMethodId: z.string().uuid(),
  amountLocal: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^[0-9]+(\.[0-9]{1,2})?$/.test(v) && Number(v) > 0, {
      message: "Monto inválido (máximo 2 decimales, positivo).",
    }),
  reference: z.string().max(120).nullable().optional(),
  receiptPath: z.string().max(260).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión para recargar saldo." }, { status: 401 });
  }

  let body: z.infer<typeof TopupSchema>;
  try {
    body = TopupSchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "Revisa el monto ingresado (debe ser positivo y con máximo 2 decimales)." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.rpc("request_topup", {
    p_payment_method_id: body.paymentMethodId,
    p_amount_local: Number(body.amountLocal),
    p_reference: body.reference ? sanitizePlainText(body.reference, 120) : undefined,
    p_receipt_path: body.receiptPath ?? undefined,
  });

  if (error || !data) {
    const mapped = mapSafeBusinessError(error, "No se pudo registrar la recarga.");
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  const result = data as { topup_id: string; amount_usd: number };

  void sendPushToAdmins("wallet", {
    title: "Nueva Solicitud de Recarga de Saldo",
    body: `${profile.full_name} envió comprobante por $${Number(result.amount_usd).toFixed(2)} USD para verificación.`,
    url: "/admin/saldo",
    tag: `topup-${result.topup_id}`,
  });

  return NextResponse.json(result);
}
