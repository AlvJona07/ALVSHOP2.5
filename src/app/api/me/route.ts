import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile) {
    return NextResponse.json({
      profile: null,
      balanceUsd: "0.0000",
      unreadNotifications: 0,
    });
  }

  const [walletRes, notifRes] = await Promise.all([
    supabase.from("wallets").select("balance").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null),
  ]);

  return NextResponse.json({
    profile: {
      ...profile,
      email: String(profile.email),
      nickname: profile.nickname ? String(profile.nickname) : null,
      admin_permissions: Array.isArray(profile.admin_permissions)
        ? profile.admin_permissions
        : [],
    },
    balanceUsd: String(walletRes.data?.balance ?? "0.0000"),
    unreadNotifications: notifRes.count || 0,
  });
}

export async function PATCH(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "Inicia sesión primero." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { defaultGiftMessage?: string };
  const cleanMsg = sanitizePlainText(String(body.defaultGiftMessage || ""), 88);

  const { error } = await supabase
    .from("profiles")
    .update({ default_gift_message: cleanMsg || null } as never)
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: "No se pudo guardar el mensaje." }, { status: 400 });
  }

  return NextResponse.json({ ok: true, defaultGiftMessage: cleanMsg });
}
