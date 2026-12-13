import { NextResponse } from "next/server";
import { getRelsApiKey, getRelsLiveStock } from "@/lib/integrations/relsstore";

export async function GET() {
  const key = await getRelsApiKey();
  if (!key) {
    return NextResponse.json({
      configured: false,
      vivo: false,
      regiones: [],
    });
  }

  try {
    const data = await getRelsLiveStock();
    return NextResponse.json({ configured: true, ...data });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        vivo: false,
        regiones: [],
        error: err instanceof Error ? err.message : "No se pudo consultar stock en vivo",
      },
      { status: 502 }
    );
  }
}
