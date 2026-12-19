import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminContext } from "@/lib/security/auth-guard";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cacheInvalidate } from "@/lib/redis/store";

const ReorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1).max(200),
});

/**
 * POST /api/admin/catalog/reorder
 * Reordena en tiempo real las etiquetas (categorías, subcategorías o productos)
 * actualizando sort_order en catalog_items (solo Administradores).
 */
export async function POST(req: NextRequest) {
  try {
    await requireAdminContext("catalog");
  } catch {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  let body: z.infer<typeof ReorderSchema>;
  try {
    body = ReorderSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Lista de IDs inválida." }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  const updates = body.orderedIds.map((id, index) =>
    admin
      .from("catalog_items")
      .update({ sort_order: index * 10 })
      .eq("id", id)
  );

  const results = await Promise.all(updates);
  const firstError = results.find((r) => r.error)?.error;
  if (firstError) {
    return NextResponse.json({ error: firstError.message }, { status: 400 });
  }

  await Promise.all([
    cacheInvalidate("alv:catalog:base:v1"),
    cacheInvalidate("alv:catalog:base:v1:home"),
    cacheInvalidate("alv:catalog:tree:v1"),
    cacheInvalidate("alv:bootstrap:v1"),
  ]);

  return NextResponse.json({ ok: true });
}
