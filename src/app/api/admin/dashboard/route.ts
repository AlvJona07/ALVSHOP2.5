import { NextResponse } from "next/server";
import { requireAdminContext } from "@/lib/security/auth-guard";

export async function GET() {
  try {
    const { supabase } = await requireAdminContext("dashboard");
    const { data, error } = await supabase.rpc("admin_dashboard_stats");
    if (error) throw error;
    return NextResponse.json({ stats: data });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}
