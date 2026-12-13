import { NextResponse } from "next/server";
import {
  getRelsApiKey,
  getRelsFreeFireGiftProducts,
} from "@/lib/integrations/relsstore";

export async function GET() {
  const key = await getRelsApiKey();
  if (!key) {
    return NextResponse.json({
      configured: false,
      productos: [],
    });
  }

  try {
    const data = await getRelsFreeFireGiftProducts();
    return NextResponse.json({ configured: true, ...data });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        productos: [],
        error:
          err instanceof Error
            ? err.message
            : "No se pudieron obtener los productos de Free Fire",
      },
      { status: 502 }
    );
  }
}
