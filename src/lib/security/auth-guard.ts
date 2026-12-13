import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUserBlockedByKillSwitch } from "@/lib/redis/store";
import type { AdminPermission } from "@/lib/constants";

export async function getAuthenticatedContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, profile: null };

  if (await isUserBlockedByKillSwitch(user.id)) {
    return { supabase, user: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.is_suspended) {
    return { supabase, user: null, profile: null };
  }

  return { supabase, user, profile };
}

export async function requireAdminContext(permission?: AdminPermission) {
  const ctx = await getAuthenticatedContext();
  if (!ctx.user || !ctx.profile || ctx.profile.is_guest) {
    throw new Error("AUTH_REQUIRED");
  }
  const role = ctx.profile.role;
  if (role !== "admin_principal" && role !== "admin_secundario") {
    throw new Error("FORBIDDEN");
  }
  if (role === "admin_secundario" && permission) {
    const perms = Array.isArray(ctx.profile.admin_permissions)
      ? (ctx.profile.admin_permissions as string[])
      : [];
    if (!perms.includes(permission)) {
      throw new Error("FORBIDDEN");
    }
  }
  return ctx;
}
