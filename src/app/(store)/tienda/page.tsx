"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CatalogExplorer } from "@/components/store/CatalogExplorer";

function TiendaContent() {
  const searchParams = useSearchParams();
  const initialCatSlug = searchParams.get("cat");

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <CatalogExplorer initialCatSlug={initialCatSlug} showSearch compactHeader={false} />
    </div>
  );
}

export default function TiendaPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-400">Cargando tienda...</div>}>
      <TiendaContent />
    </Suspense>
  );
}
