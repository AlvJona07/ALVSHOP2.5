import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";
import { sanitizePlainText } from "@/lib/security/sanitize";

export async function GET() {
  try {
    await requireAdminContext("catalog");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const admin = getSupabaseAdminClient();
  const [pkgRes, brandRes] = await Promise.all([
    admin.from("likes_packages").select("*").order("sort_order").order("likes_amount"),
    admin
      .from("branding_settings")
      .select("likes_layout" as never)
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const likesLayout =
    (brandRes.data as { likes_layout?: string } | null)?.likes_layout === "row"
      ? "row"
      : "grid";

  return NextResponse.json({
    packages: pkgRes.data || [],
    likesLayout,
  });
}

const PackageSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(100),
  category_group: z.string().max(80).optional().default("Likes Básicos (200 x día)"),
  subtitle: z.string().max(120).optional().default(""),
  likes_amount: z.number().int().min(1).max(1000000),
  price_usd: z.number().min(0.01).max(10000),
  is_active: z.boolean().optional().default(true),
  sort_order: z.number().int().optional().default(0),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdminContext("catalog");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof PackageSchema>;
  try {
    body = PackageSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Datos del paquete de Likes inválidos." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const payload = {
    name: sanitizePlainText(body.name, 100),
    category_group: sanitizePlainText(body.category_group, 80) || "Likes Básicos",
    subtitle: sanitizePlainText(body.subtitle, 120) || null,
    likes_amount: body.likes_amount,
    price_usd: Number(body.price_usd.toFixed(4)),
    is_active: body.is_active,
    sort_order: body.sort_order,
  };

  if (body.id) {
    const { error } = await admin
      .from("likes_packages")
      .update(payload as never)
      .eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  } else {
    const { error } = await admin.from("likes_packages").insert(payload as never);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdminContext("catalog");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { likesLayout?: string };
  const layout = body.likesLayout === "row" ? "row" : "grid";

  const admin = getSupabaseAdminClient();
  const { error } = await admin
    .from("branding_settings")
    .update({ likes_layout: layout } as never)
    .eq("id", 1);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await cacheInvalidate("alv:bootstrap:v1");
  return NextResponse.json({ ok: true, likesLayout: layout });
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdminContext("catalog");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta ID." }, { status: 400 });

  const admin = getSupabaseAdminClient();
  const { error } = await admin.from("likes_packages").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
