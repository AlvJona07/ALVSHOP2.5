import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";

export async function GET() {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ notifications: [] });
  }

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return NextResponse.json({ notifications: data || [] });
}

export async function PATCH() {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  await supabase.rpc("mark_notifications_read");
  return NextResponse.json({ ok: true });
}
