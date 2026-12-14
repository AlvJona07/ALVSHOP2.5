import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapSafeBusinessError } from "@/lib/security/csrf";
import { setUserKillSwitch } from "@/lib/redis/store";

export async function GET(req: NextRequest) {
  try {
    const { supabase, profile } = await requireAdminContext("users");

    if (req.nextUrl.searchParams.get("audit") === "1") {
      if (profile!.role !== "admin_principal") {
        return NextResponse.json({ error: "Solo Admin Principal." }, { status: 403 });
      }
      const { data } = await supabase.rpc("admin_list_audit_logs", {
        p_limit: 150,
        p_offset: 0,
      });
      return NextResponse.json({ logs: data || [] });
    }

    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const country = (req.nextUrl.searchParams.get("country") || "").trim();

    const admin = getSupabaseAdminClient();
    let query = admin
      .from("profiles")
      .select("*, wallets(balance)")
      .eq("is_guest", false)
      .order("created_at", { ascending: false })
      .limit(120);

    if (country) {
      query = query.eq("country", country.toUpperCase());
    }
    if (q) {
      const safe = q.replace(/[%_,]/g, "");
      query = query.or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%`);
    }

    const { data } = await query;
    return NextResponse.json({ users: data || [] });
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
}

export async function PATCH(req: NextRequest) {
  let supabase;
  let meRole: string;
  try {
    const ctx = await requireAdminContext("users");
    supabase = ctx.supabase;
    meRole = ctx.profile!.role;
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await req.json();
  const userId = z.string().uuid().parse(body.userId);

  const rawWaCode = String(body.whatsappCountryCode || "").trim();
  const normalizedWaCode = rawWaCode
    ? rawWaCode.startsWith("+")
      ? rawWaCode
      : `+${rawWaCode.replace(/[^0-9]/g, "")}`
    : "";

  try {
    const { error: uErr } = await supabase.rpc("admin_update_user", {
      p_user_id: userId,
      p_full_name: String(body.fullName || "").trim().slice(0, 120),
      p_whatsapp_country_code: normalizedWaCode,
      p_whatsapp_number: String(body.whatsappNumber || "").replace(/[^0-9]/g, ""),
      p_country: body.country ? String(body.country).trim().toUpperCase().slice(0, 2) : "",
      p_age: body.age ? Number(body.age) : (null as unknown as number),
      p_nickname: body.nickname ? String(body.nickname).trim() : "",
    });
    if (uErr) throw uErr;

    if (body.rank) {
      const { error: rErr } = await supabase.rpc("admin_set_user_rank", {
        p_user_id: userId,
        p_rank: body.rank,
        p_expires_at: body.rankExpiresAt || undefined,
      });
      if (rErr) throw rErr;
    }

    if (body.role && (meRole === "admin_principal" || meRole === "admin_secundario")) {
      const { error: roleErr } = await supabase.rpc("admin_set_user_role", {
        p_user_id: userId,
        p_role: body.role,
        p_permissions: Array.isArray(body.permissions) ? body.permissions : [],
      });
      if (roleErr) throw roleErr;
    }

    if (body.balanceDelta !== undefined && Number(body.balanceDelta) !== 0) {
      const { error: bErr } = await supabase.rpc("admin_adjust_balance", {
        p_user_id: userId,
        p_amount: Number(Number(body.balanceDelta).toFixed(2)),
        p_reason: String(body.balanceReason || "Ajuste manual desde Usuarios"),
      });
      if (bErr) throw bErr;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[admin/users PATCH]", err);
    const mapped = mapSafeBusinessError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function PUT(req: NextRequest) {
  let supabase;
  try {
    ({ supabase } = await requireAdminContext("users"));
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const { userId, suspended, reason } = z
    .object({
      userId: z.string().uuid(),
      suspended: z.boolean(),
      reason: z.string().max(300).optional(),
    })
    .parse(await req.json());

  const { error } = await supabase.rpc("admin_set_user_suspended", {
    p_user_id: userId,
    p_suspended: suspended,
    p_reason: reason,
  });

  if (error) {
    const mapped = mapSafeBusinessError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  // Kill-Switch inmediato en Redis + revocación en Supabase Auth (Sección 6.4.1)
  await setUserKillSwitch(userId, suspended ? "suspended" : "active");
  if (suspended) {
    const admin = getSupabaseAdminClient();
    await admin.auth.admin.signOut(userId).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
