import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";
import type { Database } from "@/types/database.types";

const UpdateProfileSchema = z
  .object({
    avatarUrl: z.string().max(500).nullable().optional(),
    nickname: z
      .string()
      .regex(/^[A-Za-z0-9_.]{3,24}$/)
      .optional(),
    country: z.string().length(2).nullable().optional(),
    age: z.number().int().min(10).max(120).nullable().optional(),
    bio: z.string().max(300).optional(),
    newPassword: z.string().min(8).max(128).optional(),
  })
  .strict();

export async function PATCH(req: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user || !profile || profile.is_guest) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  let body: z.infer<typeof UpdateProfileSchema>;
  try {
    body = UpdateProfileSchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "Datos de perfil inválidos o propiedades no permitidas." },
      { status: 400 }
    );
  }

  if (body.avatarUrl && !isSafeHttpUrl(body.avatarUrl)) {
    return NextResponse.json({ error: "URL de avatar no válida." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const patch: Database["public"]["Tables"]["profiles"]["Update"] = {};

  if (body.avatarUrl !== undefined) patch.avatar_url = body.avatarUrl;
  if (body.country !== undefined) patch.country = body.country ? body.country.toUpperCase() : null;
  if (body.age !== undefined) patch.age = body.age;
  if (body.bio !== undefined) patch.bio = sanitizePlainText(body.bio, 300);

  if (body.nickname && !profile.nickname) {
    const { data: avail } = await admin.rpc("is_nickname_available", {
      p_nickname: body.nickname,
    });
    if (!avail) {
      return NextResponse.json({ error: "Ese Nickname ya está ocupado." }, { status: 409 });
    }
    patch.nickname = body.nickname;
  }

  if (Object.keys(patch).length > 0) {
    const { error } = await admin.from("profiles").update(patch).eq("id", user.id);
    if (error) {
      return NextResponse.json({ error: "No se pudo actualizar el perfil." }, { status: 400 });
    }
  }

  if (body.newPassword) {
    const { error: pwdErr } = await supabase.auth.updateUser({
      password: body.newPassword,
    });
    if (pwdErr) {
      return NextResponse.json(
        { error: "No se pudo actualizar la contraseña." },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ ok: true });
}
