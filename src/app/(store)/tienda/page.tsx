"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronRight,
  FolderOpen,
  Home,
  Loader2,
  Package,
  Search,
  ShoppingCart,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { CheckoutModal, type PurchasableItem } from "@/components/store/CheckoutModal";
import { RelsLiveStockBanner } from "@/components/store/RelsLiveStockBanner";

interface CatalogNode extends PurchasableItem {
  parent_id: string | null;
  level: "category" | "subcategory" | "product" | "subproduct";
  slug: string;
  has_children: boolean;
}

function StoreCatalogContent() {
  const searchParams = useSearchParams();
  const initialCatSlug = searchParams.get("cat");
  const { activeCurrency } = useApp();

  const [nodes, setNodes] = useState<CatalogNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [checkoutItem, setCheckoutItem] = useState<PurchasableItem | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch("/api/catalog?tree=1")
      .then((r) => r.json())
      .then((data) => {
        const all: CatalogNode[] = data.items || [];
        setNodes(all);
        if (initialCatSlug) {
          const found = all.find((n) => n.parent_id === null && n.slug === initialCatSlug);
          if (found) setCurrentParentId(found.id);
        }
      })
      .finally(() => setLoading(false));
  }, [initialCatSlug]);

  const breadcrumbs = useMemo(() => {
    const trail: CatalogNode[] = [];
    const visited = new Set<string>();
    let cursor = nodes.find((n) => n.id === currentParentId) || null;
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      trail.unshift(cursor);
      const pid = cursor.parent_id;
      cursor = pid ? nodes.find((n) => n.id === pid) || null : null;
    }
    return trail;
  }, [nodes, currentParentId]);

  const visibleNodes = useMemo(() => {
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return nodes.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          (n.description || "").toLowerCase().includes(q)
      );
    }
    return nodes.filter((n) => n.parent_id === currentParentId);
  }, [nodes, currentParentId, search]);

  const hasRelsProducts = useMemo(
    () => nodes.some((n) => n.external_provider === "rels_store"),
    [nodes]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      {/* Cabecera y buscador */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">Catálogo ALV SHOP</h1>
          <p className="text-xs text-slate-400 mt-1">
            Entrega digital inmediata y pagos verificados en tiempo real
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto o categoría..."
            className="w-full rounded-xl bg-[#111827] border border-sky-500/25 pl-10 pr-4 py-2.5 text-xs text-white focus:border-[#0066FF] focus:outline-none"
          />
        </div>
      </div>

      {hasRelsProducts && <RelsLiveStockBanner />}

      {/* Breadcrumbs secuenciales multinivel */}
      <nav className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs">
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setCurrentParentId(null);
          }}
          className="inline-flex items-center gap-1 font-bold text-sky-400 hover:text-white transition"
        >
          <Home className="h-3.5 w-3.5" /> Categorías
        </button>
        {breadcrumbs.map((b) => (
          <React.Fragment key={b.id}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCurrentParentId(b.id);
              }}
              className="font-semibold text-slate-200 hover:text-sky-400 transition"
            >
              {b.name}
            </button>
          </React.Fragment>
        ))}
      </nav>

      {/* Grid de niveles / productos */}
      {loading ? (
        <div className="py-16 flex items-center justify-center text-sky-400 gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-sm font-semibold">Cargando catálogo...</span>
        </div>
      ) : visibleNodes.length === 0 ? (
        <div className="alv-card rounded-2xl p-12 text-center space-y-2">
          <Package className="h-10 w-10 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-slate-300">
            No se encontraron elementos en este nivel.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleNodes.map((node) =>
            node.has_children ? (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentParentId(node.id);
                }}
                className="text-left alv-card alv-card-hover rounded-2xl p-4 flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="h-36 w-full rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden">
                    {node.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={node.image_url}
                        alt={node.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FolderOpen className="h-10 w-10 text-sky-400" />
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      Explorar sección
                    </span>
                    <h3 className="text-base font-extrabold text-white group-hover:text-sky-300 transition">
                      {node.name}
                    </h3>
                    {node.description && (
                      <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                        {node.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-sky-400 pt-2 border-t border-slate-800">
                  <span>Ver opciones</span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </button>
            ) : (
              <div
                key={node.id}
                className="alv-card alv-card-hover rounded-2xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="h-36 w-full rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden">
                    {node.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={node.image_url}
                        alt={node.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-10 w-10 text-sky-400/70" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{node.name}</h3>
                    {node.description && (
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                        {node.description}
                      </p>
                    )}
                    {node.stock_available !== null && (
                      <span
                        className={`inline-block mt-2 rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                          node.stock_available > 0
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                            : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                        }`}
                      >
                        {node.stock_available > 0
                          ? `Entrega inmediata (${node.stock_available} disp.)`
                          : "Agotado temporalmente"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
                  <div>
                    <p className="text-[10px] text-slate-400">Tu precio</p>
                    <p className="text-base font-black text-sky-300">
                      {formatMoney(node.price_usd, activeCurrency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={node.stock_available !== null && node.stock_available <= 0}
                    onClick={() => setCheckoutItem(node)}
                    className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" /> Comprar
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      <CheckoutModal item={checkoutItem} onClose={() => setCheckoutItem(null)} />
    </div>
  );
}

export default function TiendaPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-400">Cargando tienda...</div>}>
      <StoreCatalogContent />
    </Suspense>
  );
}
