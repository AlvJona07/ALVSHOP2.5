import { NextResponse } from "next/server";
import { getCachedBootstrap } from "@/lib/cache/site-config";

export async function GET() {
  const payload = await getCachedBootstrap();
  return NextResponse.json(payload);
}
