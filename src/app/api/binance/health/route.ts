import { NextResponse } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { checkBinanceBotHealth } from "@/lib/binance/client";

export async function GET() {
  try {
    await requireAdminContext("integrations");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const health = await checkBinanceBotHealth();
  if (!health.ok) {
    return NextResponse.json(
      {
        error: health.error || "No se pudo conectar con Binance Core API.",
        configured: health.configured,
        proxyConfigured: health.proxyConfigured,
      },
      { status: health.configured ? 502 : 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    configured: health.configured,
    proxyConfigured: health.proxyConfigured,
    readOnlySafe: health.readOnlySafe,
    ipRestrict: health.ipRestrict,
    transactionsFound: health.recentCount ?? 0,
    accountUid: health.accountUid ?? null,
  });
}
