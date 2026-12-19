"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ChevronRight,
  Flame,
  FolderOpen,
  Gamepad2,
  Home,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { buildGoogleFontsHref, getFontCss } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { CheckoutModal, type PurchasableItem } from "@/components/store/CheckoutModal";
import { RelsLiveStockBanner } from "@/components/store/RelsLiveStockBanner";
import {
  FreeFireGiftsView,
  isFreeFireGiftItem,
} from "@/components/store/FreeFireGiftsView";
import {
  MaintenanceAlertModal,
  findMatchingMaintenanceAlert,
} from "@/components/store/StoreAnnouncementModal";

function cleanPublicDescription(raw?: string | null, fallback = "Recarga directa por ID"): string {
  if (!raw) return fallback;
  if (/recargas\s*am[eé]rica|rels\s*store|hexz|conectado\s*v[ií]a|producto\s*\(pin\)/i.test(raw)) {
    return fallback;
  }
  return raw;
}

export interface CatalogNode extends PurchasableItem {
  parent_id: string | null;
  level: "category" | "subcategory" | "product" | "subproduct";
  slug: string;
  has_children: boolean;
  chip_style?: {
    label?: string;
    icon?: string;
    bg?: string;
    text?: string;
    border?: string;
  };
}

function collectSellableDescendants(
  rootId: string,
  byParent: Map<string | null, CatalogNode[]>
): CatalogNode[] {
  const result: CatalogNode[] = [];
  const stack = [...(byParent.get(rootId) || [])];
  const visited = new Set<string>();

  while (stack.length > 0) {
    const cur = stack.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    if (!cur.has_children) {
      result.push(cur);
    } else {
      const children = byParent.get(cur.id) || [];
      stack.push(...children);
    }
  }
  return result;
}

export function CatalogExplorer({
  initialCatSlug,
  showSearch = true,
  compactHeader = false,
}: {
  initialCatSlug?: string | null;
  showSearch?: boolean;
  compactHeader?: boolean;
}) {
  const { activeCurrency, profile, announcements } = useApp();

  const isAdmin = Boolean(
    profile &&
      !profile.is_guest &&
      (profile.role === "admin_principal" || profile.role === "admin_secundario")
  );

  const [nodes, setNodes] = useState<CatalogNode[]>([]);
  const [hasRelsProducts, setHasRelsProducts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedSubTabId, setSelectedSubTabId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [checkoutItem, setCheckoutItem] = useState<PurchasableItem | null>(null);
  const [checkoutInitQty, setCheckoutInitQty] = useState<number | undefined>(undefined);
  const [checkoutInitFields, setCheckoutInitFields] = useState<
    Record<string, string> | undefined
  >(undefined);
  const [reorderMode, setReorderMode] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/catalog?tree=1")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const all: CatalogNode[] = data.items || [];
        setNodes(all);
        setHasRelsProducts(Boolean(data.hasRelsProducts));
        if (initialCatSlug) {
          const foundRoot = all.find(
            (n) => n.parent_id === null && n.slug === initialCatSlug
          );
          if (foundRoot) {
            setSelectedCatId(foundRoot.id);
          } else {
            const foundGame = all.find(
              (n) => n.slug === initialCatSlug && n.has_children
            );
            if (foundGame) {
              setSelectedGameId(foundGame.id);
              if (foundGame.parent_id) setSelectedCatId(foundGame.parent_id);
            }
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCatSlug]);

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Carga dinámica de tipografías personalizadas configuradas en ítems del catálogo
  useEffect(() => {
    const customFonts = Array.from(
      new Set(nodes.map((n) => n.font_family).filter((f): f is string => Boolean(f && f !== "Inter")))
    );
    if (customFonts.length === 0) return;
    let link = document.getElementById("alv-catalog-custom-fonts") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = "alv-catalog-custom-fonts";
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    const href = buildGoogleFontsHref(customFonts);
    if (link.href !== href) link.href = href;
  }, [nodes]);
  const byParent = useMemo(() => {
    const map = new Map<string | null, CatalogNode[]>();
    for (const n of nodes) {
      const list = map.get(n.parent_id) || [];
      list.push(n);
      map.set(n.parent_id, list);
    }
    return map;
  }, [nodes]);

  const rootCategories = useMemo(
    () => (byParent.get(null) || []).filter((n) => n.level === "category" || n.has_children),
    [byParent]
  );

  // Calcula precio mínimo ("Desde $X.XX") de todos los paquetes vendibles descendientes
  const minPriceByNode = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const n of nodes) {
      if (!n.has_children) {
        map.set(n.id, Number(n.price_usd || 0));
      } else {
        const sellables = collectSellableDescendants(n.id, byParent);
        if (sellables.length === 0) {
          map.set(n.id, null);
        } else {
          const minVal = Math.min(...sellables.map((s) => Number(s.price_usd || 0)));
          map.set(n.id, minVal);
        }
      }
    }
    return map;
  }, [nodes, byParent]);

  // Juegos / servicios visibles en el grid principal (nivel 2 o categorías vendibles directas)
  const gameGridItems = useMemo(() => {
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return nodes.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          (n.description || "").toLowerCase().includes(q)
      );
    }

    if (selectedCatId === "all") {
      const list: CatalogNode[] = [];
      for (const root of nodes.filter((n) => n.parent_id === null)) {
        if (!root.has_children) {
          list.push(root);
        } else {
          const children = byParent.get(root.id) || [];
          list.push(...children);
        }
      }
      return list;
    }

    const chosen = byId.get(selectedCatId);
    if (!chosen) return [];
    if (!chosen.has_children) return [chosen];
    return byParent.get(chosen.id) || [];
  }, [nodes, byId, byParent, selectedCatId, search]);

  const selectedGame = selectedGameId ? byId.get(selectedGameId) || null : null;

  // Subcategorías / pestañas internas dentro del juego seleccionado
  const gameSubTabs = useMemo(() => {
    if (!selectedGame) return [];
    const direct = byParent.get(selectedGame.id) || [];
    // Muestra como pestaña cualquier subcategoría o grupo contenedor que tenga ítems o sea sección
    return direct.filter(
      (c) =>
        c.has_children &&
        (c.level === "subcategory" || collectSellableDescendants(c.id, byParent).length > 1)
    );
  }, [selectedGame, byParent]);

  // Paquetes vendibles visibles dentro del juego (con o sin pestaña seleccionada)
  const allGamePackages = useMemo(() => {
    if (!selectedGame) return [];
    return collectSellableDescendants(selectedGame.id, byParent);
  }, [selectedGame, byParent]);

  const giftPackages = useMemo(
    () => allGamePackages.filter((p) => isFreeFireGiftItem(p)),
    [allGamePackages]
  );

  const gamePackages = useMemo(() => {
    if (!selectedGame) return [];
    if (selectedSubTabId === "__ff_gifts__") return giftPackages;
    if (selectedSubTabId !== "all") {
      return collectSellableDescendants(selectedSubTabId, byParent);
    }
    return allGamePackages;
  }, [selectedGame, selectedSubTabId, byParent, allGamePackages, giftPackages]);

  const isFreeFireSelected = useMemo(() => {
    if (!selectedGame) return false;
    const s = `${selectedGame.slug} ${selectedGame.name}`.toLowerCase();
    return s.includes("free-fire") || s.includes("free fire");
  }, [selectedGame]);

  const showGiftsInteractiveView = useMemo(() => {
    if (!isFreeFireSelected || gamePackages.length === 0) return false;
    if (selectedSubTabId === "__ff_gifts__") return true;
    if (selectedSubTabId !== "all") {
      return gamePackages.every((p) => isFreeFireGiftItem(p));
    }
    return false;
  }, [isFreeFireSelected, selectedSubTabId, gamePackages]);

  const gameBreadcrumbs = useMemo(() => {
    const trail: CatalogNode[] = [];
    let cur = selectedGame;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      trail.unshift(cur);
      cur = cur.parent_id ? byId.get(cur.parent_id) || null : null;
    }
    return trail;
  }, [selectedGame, byId]);

  // Reordenamiento en vivo de etiquetas (solo Admin)
  async function moveChip(list: CatalogNode[], index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= list.length || savingOrder) return;

    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const orderedIds = reordered.map((n) => n.id);
    const orderRank = new Map(orderedIds.map((id, i) => [id, i]));

    // Actualización optimista inmediata en la UI
    setNodes((prev) => {
      const next = [...prev];
      const positions: number[] = [];
      const subset: CatalogNode[] = [];
      next.forEach((n, idx) => {
        if (orderRank.has(n.id)) {
          positions.push(idx);
          subset.push(n);
        }
      });
      subset.sort((a, b) => (orderRank.get(a.id) ?? 0) - (orderRank.get(b.id) ?? 0));
      positions.forEach((pos, idx) => {
        next[pos] = subset[idx];
      });
      return next;
    });

    setSavingOrder(true);
    try {
      const res = await fetch("/api/admin/catalog/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "No se pudo guardar el orden");
      }
      toast.success("Orden de etiquetas actualizado en tiempo real.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al reordenar");
    } finally {
      setSavingOrder(false);
    }
  }

  // Aviso de mantenimiento activo para la vista/subcategoría actual
  const activeMaintenanceAlert = useMemo(() => {
    if (selectedGame) {
      const activeTabNode =
        selectedSubTabId !== "all" && selectedSubTabId !== "__ff_gifts__"
          ? byId.get(selectedSubTabId)
          : null;
      const categoryIds = [
        ...(activeTabNode ? [activeTabNode.id] : []),
        selectedGame.id,
        ...(selectedGame.parent_id ? [selectedGame.parent_id] : []),
      ];
      return findMatchingMaintenanceAlert(announcements, {
        scope:
          selectedSubTabId === "__ff_gifts__" || showGiftsInteractiveView
            ? "ff_gifts"
            : undefined,
        categoryIds,
        activeTabName: activeTabNode?.name || selectedGame.name,
      });
    }
    if (selectedCatId !== "all") {
      const catNode = byId.get(selectedCatId);
      return findMatchingMaintenanceAlert(announcements, {
        categoryIds: [selectedCatId],
        activeTabName: catNode?.name,
      });
    }
    return null;
  }, [announcements, selectedGame, selectedSubTabId, selectedCatId, byId, showGiftsInteractiveView]);

  const currentAlertDismissKey = activeMaintenanceAlert
    ? `${activeMaintenanceAlert.id}:${selectedGameId || selectedCatId}:${selectedSubTabId}`
    : null;
  const showMaintenanceModal = Boolean(
    activeMaintenanceAlert && currentAlertDismissKey && !dismissedAlertKeys[currentAlertDismissKey]
  );
  const purchasesPaused = Boolean(activeMaintenanceAlert?.pause_purchases);

  // ---------------------------------------------------------------------------
  // VISTA 2: DENTRO DE UN JUEGO / SERVICIO (Banner + Pastillas + Grid 2 cols)
  // ---------------------------------------------------------------------------
  if (selectedGame) {
    const activeTabName =
      selectedSubTabId === "all"
        ? "Todos los paquetes"
        : byId.get(selectedSubTabId)?.name || "Paquetes";

    return (
      <div className="space-y-5">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
          <button
            type="button"
            onClick={() => {
              setSelectedGameId(null);
              setSelectedSubTabId("all");
            }}
            className="inline-flex items-center gap-1 font-bold text-sky-400 hover:text-white transition"
          >
            <Home className="h-3.5 w-3.5" /> Inicio
          </button>
          {gameBreadcrumbs.map((b, idx) => {
            const isLast = idx === gameBreadcrumbs.length - 1;
            return (
              <React.Fragment key={b.id}>
                <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                {isLast ? (
                  <span className="font-bold text-white">{b.name}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGameId(null);
                      setSelectedCatId(b.id);
                      setSelectedSubTabId("all");
                    }}
                    className="font-semibold text-slate-300 hover:text-sky-400 transition"
                  >
                    {b.name}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Banner del Juego con imagen configurada en Admin */}
        <div className="relative overflow-hidden rounded-2xl border border-sky-500/25 bg-[#0D1117] min-h-[112px] sm:min-h-[140px] flex items-center">
          {selectedGame.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selectedGame.image_url}
              alt={selectedGame.name}
              className="absolute inset-0 h-full w-full object-cover opacity-45"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#090B10]/95 via-[#090B10]/75 to-transparent" />
          <div className="relative z-10 p-5 sm:p-7 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
              {selectedGame.name}
            </h2>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#111827]/90 border border-sky-500/30 px-3 py-1 text-[11px] font-bold text-sky-200">
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>{selectedGame.description || "Recarga por ID • Instantáneo"}</span>
            </div>
          </div>
        </div>

        {isFreeFireSelected && hasRelsProducts && <RelsLiveStockBanner />}

        {/* Pastillas / Pestañas internas (Subcategorías + Likes si es Free Fire) */}
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubTabId("all")}
            className={cn(
              "rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border transition",
              selectedSubTabId === "all"
                ? "bg-[#0066FF] border-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                : "bg-[#111827] border-slate-800 text-slate-300 hover:border-sky-500/40 hover:text-white"
            )}
          >
            Todos
          </button>

          {gameSubTabs.map((sub, idx) => {
            const active = selectedSubTabId === sub.id;
            const cs = sub.chip_style;
            const hasCustom = Boolean(cs && (cs.bg || cs.text || cs.border));
            return (
              <div key={sub.id} className="inline-flex items-center gap-1">
                {isAdmin && reorderMode && (
                  <button
                    type="button"
                    disabled={idx === 0 || savingOrder}
                    onClick={() => void moveChip(gameSubTabs, idx, -1)}
                    title="Mover a la izquierda"
                    className="h-7 w-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 hover:bg-amber-500/35 disabled:opacity-30 inline-flex items-center justify-center"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSubTabId(sub.id)}
                  style={
                    !active && hasCustom
                      ? {
                          backgroundColor: cs?.bg || undefined,
                          color: cs?.text || undefined,
                          borderColor: cs?.border || undefined,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border transition",
                    active
                      ? "bg-[#0066FF] border-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                      : "bg-[#111827] border-slate-800 text-slate-300 hover:border-sky-500/40 hover:text-white"
                  )}
                >
                  {cs?.icon && <span>{cs.icon}</span>}
                  <span>{cs?.label?.trim() || sub.name}</span>
                </button>
                {isAdmin && reorderMode && (
                  <button
                    type="button"
                    disabled={idx === gameSubTabs.length - 1 || savingOrder}
                    onClick={() => void moveChip(gameSubTabs, idx, 1)}
                    title="Mover a la derecha"
                    className="h-7 w-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 hover:bg-amber-500/35 disabled:opacity-30 inline-flex items-center justify-center"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {isFreeFireSelected && giftPackages.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedSubTabId("__ff_gifts__")}
              className={cn(
                "rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border transition",
                selectedSubTabId === "__ff_gifts__"
                  ? "bg-[#0066FF] border-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                  : "bg-[#111827] border-amber-500/35 text-amber-300 hover:border-amber-400 hover:text-white"
              )}
            >
              🎁 Pases, Cajas y Fragmentos
            </button>
          )}

          {isFreeFireSelected && (
            <Link
              href="/likes"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border bg-[#111827] border-rose-500/30 text-rose-300 hover:border-rose-400 hover:text-white transition"
            >
              <Flame className="h-3.5 w-3.5 text-rose-400" /> Likes
            </Link>
          )}

          {isAdmin && gameSubTabs.length > 1 && (
            <button
              type="button"
              onClick={() => setReorderMode((r) => !r)}
              className={cn(
                "ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold border transition",
                reorderMode
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-[#111827] border-amber-500/35 text-amber-300 hover:bg-amber-500/15"
              )}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {reorderMode ? "Listo" : "Ordenar etiquetas"}
            </button>
          )}
        </div>

        {activeMaintenanceAlert && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>
                <strong className="text-amber-300">{activeMaintenanceAlert.title}:</strong>{" "}
                {activeMaintenanceAlert.subtitle || activeMaintenanceAlert.message}
              </span>
            </div>
            {currentAlertDismissKey && (
              <button
                type="button"
                onClick={() =>
                  setDismissedAlertKeys((prev) => ({ ...prev, [currentAlertDismissKey]: false }))
                }
                className="text-[11px] font-bold text-amber-300 underline hover:text-white"
              >
                Ver aviso completo
              </button>
            )}
          </div>
        )}

        {/* Cabecera de paquetes */}
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-sky-400">
              {activeTabName}
            </p>
            <p className="text-xs text-slate-400">
              Mostrando {gamePackages.length} {gamePackages.length === 1 ? "paquete" : "paquetes"}
            </p>
          </div>
        </div>

        {/* Vista interactiva de Pases, Cajas y Fragmentos OR cuadrícula estándar de 2 cols */}
        {showGiftsInteractiveView ? (
          <FreeFireGiftsView
            items={gamePackages}
            fallbackImage={selectedGame.image_url}
            purchasesPaused={purchasesPaused}
            pausedLabel={activeMaintenanceAlert?.title || null}
            onBuy={({ item, quantity, playerId, giftMessage }) => {
              setCheckoutInitQty(quantity);
              setCheckoutInitFields({
                player_id: playerId,
                ...(giftMessage ? { mensaje_regalo: giftMessage } : {}),
              });
              setCheckoutItem(item);
            }}
          />
        ) : gamePackages.length === 0 ? (
          <div className="alv-card rounded-2xl p-10 text-center text-xs text-slate-400">
            No hay paquetes configurados en esta subcategoría.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {gamePackages.map((pkg) => {
              const img = pkg.image_url || selectedGame.image_url;
              return (
                <div
                  key={pkg.id}
                  className="alv-card alv-card-hover rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={img}
                          alt={pkg.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package className="h-6 w-6 text-sky-400/70" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className="text-xs sm:text-sm font-black text-white leading-snug line-clamp-2"
                        style={{
                          fontFamily: getFontCss(pkg.font_family) || "var(--alv-font-catalog)",
                        }}
                      >
                        {pkg.name}
                      </h3>
                      <p className="text-[10px] sm:text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                        {cleanPublicDescription(pkg.description, "Recarga directa por ID")}
                      </p>
                      {(pkg.min_quantity || 1) > 1 && (
                        <span className="inline-block mt-1 mr-1 rounded px-1.5 py-0.5 text-[9px] font-bold border bg-sky-500/15 border-sky-500/30 text-sky-300">
                          Mín. {pkg.min_quantity} unid.
                        </span>
                      )}
                      {pkg.stock_available !== null && (
                        <span
                          className={cn(
                            "inline-block mt-1 rounded px-1.5 py-0.5 text-[9px] font-bold border",
                            pkg.stock_available > 0
                              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                              : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          )}
                        >
                          {pkg.stock_available > 0
                            ? `${pkg.stock_available} disp.`
                            : "Agotado"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-800/80">
                    <span className="text-xs sm:text-sm font-black text-sky-300 truncate">
                      {formatMoney(pkg.price_usd, activeCurrency)}
                    </span>
                    <button
                      type="button"
                      disabled={
                        purchasesPaused ||
                        (pkg.stock_available !== null && pkg.stock_available <= 0)
                      }
                      onClick={() => {
                        setCheckoutInitQty(undefined);
                        setCheckoutInitFields(undefined);
                        setCheckoutItem(pkg);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-white disabled:opacity-40 shrink-0"
                    >
                      {purchasesPaused ? "En pausa" : "Comprar"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <CheckoutModal
          item={checkoutItem}
          initialQuantity={checkoutInitQty}
          initialFieldValues={checkoutInitFields}
          onClose={() => {
            setCheckoutItem(null);
            setCheckoutInitQty(undefined);
            setCheckoutInitFields(undefined);
          }}
        />

        <MaintenanceAlertModal
          announcement={showMaintenanceModal ? activeMaintenanceAlert : null}
          onClose={() => {
            if (currentAlertDismissKey) {
              setDismissedAlertKeys((prev) => ({ ...prev, [currentAlertDismissKey]: true }));
            }
          }}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // VISTA 1: CÁPSULAS DE CATEGORÍAS + GRID 2 COLUMNAS DE JUEGOS Y SERVICIOS
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-5">
      {/* Cabecera y buscador opcional */}
      {(showSearch || !compactHeader) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {!compactHeader && (
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white">Catálogo ALV SHOP</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Entrega digital inmediata y pagos verificados en tiempo real
              </p>
            </div>
          )}

          {showSearch && (
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar juego, servicio o paquete..."
                className="w-full rounded-xl bg-[#111827] border border-sky-500/25 pl-10 pr-4 py-2.5 text-xs text-white focus:border-[#0066FF] focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Cápsulas de Categorías (Chips horizontales sin recargar la página) */}
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setSelectedCatId("all");
          }}
          className={cn(
            "rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border transition",
            selectedCatId === "all" && !search
              ? "bg-[#0066FF] border-[#0066FF] text-white shadow-lg shadow-blue-600/25"
              : "bg-[#111827] border-slate-800 text-slate-300 hover:border-sky-500/40 hover:text-white"
          )}
        >
          Todo
        </button>

        {rootCategories.map((cat, idx) => {
          const active = selectedCatId === cat.id && !search;
          const cs = cat.chip_style;
          const hasCustom = Boolean(cs && (cs.bg || cs.text || cs.border));
          return (
            <div key={cat.id} className="inline-flex items-center gap-1">
              {isAdmin && reorderMode && (
                <button
                  type="button"
                  disabled={idx === 0 || savingOrder}
                  onClick={() => void moveChip(rootCategories, idx, -1)}
                  title="Mover a la izquierda"
                  className="h-7 w-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 hover:bg-amber-500/35 disabled:opacity-30 inline-flex items-center justify-center"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedCatId(cat.id);
                }}
                style={
                  !active && hasCustom
                    ? {
                        backgroundColor: cs?.bg || undefined,
                        color: cs?.text || undefined,
                        borderColor: cs?.border || undefined,
                      }
                    : undefined
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border transition",
                  active
                    ? "bg-[#0066FF] border-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                    : "bg-[#111827] border-slate-800 text-slate-300 hover:border-sky-500/40 hover:text-white"
                )}
              >
                {cs?.icon ? (
                  <span>{cs.icon}</span>
                ) : (
                  cat.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      className="h-4 w-4 rounded-full object-cover"
                    />
                  )
                )}
                <span>{cs?.label?.trim() || cat.name}</span>
              </button>
              {isAdmin && reorderMode && (
                <button
                  type="button"
                  disabled={idx === rootCategories.length - 1 || savingOrder}
                  onClick={() => void moveChip(rootCategories, idx, 1)}
                  title="Mover a la derecha"
                  className="h-7 w-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 hover:bg-amber-500/35 disabled:opacity-30 inline-flex items-center justify-center"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <Link
          href="/likes"
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap border bg-[#111827] border-rose-500/30 text-rose-300 hover:border-rose-400 hover:text-white transition"
        >
          <Flame className="h-3.5 w-3.5 text-rose-400" /> Likes Free Fire
        </Link>

        {isAdmin && rootCategories.length > 1 && (
          <button
            type="button"
            onClick={() => setReorderMode((r) => !r)}
            className={cn(
              "ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold border transition",
              reorderMode
                ? "bg-amber-500 text-slate-950 border-amber-400"
                : "bg-[#111827] border-amber-500/35 text-amber-300 hover:bg-amber-500/15"
            )}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {reorderMode ? "Listo" : "Ordenar etiquetas"}
          </button>
        )}
      </div>

      {/* Contador de resultados */}
      <div className="flex items-center justify-between text-xs">
        <span className="font-black uppercase tracking-wider text-sky-400">
          {search.trim() ? "Resultados de búsqueda" : "Juegos y Servicios"}
        </span>
        <span className="text-slate-400">
          Mostrando {gameGridItems.length}
        </span>
      </div>

      {/* Grid de 2 columnas en móvil */}
      {loading ? (
        <div className="py-16 flex items-center justify-center text-sky-400 gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-sm font-semibold">Cargando catálogo...</span>
        </div>
      ) : gameGridItems.length === 0 ? (
        <div className="alv-card rounded-2xl p-12 text-center space-y-2">
          <Package className="h-10 w-10 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-slate-300">
            No hay elementos configurados en esta categoría.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {gameGridItems.map((node) => {
            const minPrice = minPriceByNode.get(node.id);
            if (node.has_children) {
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSelectedGameId(node.id);
                    setSelectedSubTabId("all");
                  }}
                  className="text-left alv-card alv-card-hover rounded-2xl overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    <div className="h-24 sm:h-32 w-full bg-[#0D1117] border-b border-slate-800/80 flex items-center justify-center overflow-hidden relative">
                      {node.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={node.image_url}
                          alt={node.name}
                          className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <Gamepad2 className="h-9 w-9 text-sky-400/70" />
                      )}
                    </div>
                    <div className="p-3 sm:p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className="text-sm sm:text-base font-black text-white group-hover:text-sky-300 transition truncate"
                          style={{
                            fontFamily: getFontCss(node.font_family) || "var(--alv-font-catalog)",
                          }}
                        >
                          {node.name}
                        </h3>
                        <span className="h-6 w-6 rounded-lg bg-[#161E31] border border-slate-700/80 flex items-center justify-center shrink-0 text-slate-300 group-hover:text-sky-300 group-hover:border-sky-500/40">
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-1">
                        {cleanPublicDescription(node.description, "Recargas y paquetes")}
                      </p>
                      {minPrice !== null && minPrice !== undefined && (
                        <p className="text-[11px] sm:text-xs font-extrabold text-sky-300 pt-1">
                          Desde {formatMoney(minPrice, activeCurrency)}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              );
            }

            return (
              <div
                key={node.id}
                className="alv-card alv-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-24 sm:h-32 w-full bg-[#0D1117] border-b border-slate-800/80 flex items-center justify-center overflow-hidden">
                    {node.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={node.image_url}
                        alt={node.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FolderOpen className="h-9 w-9 text-sky-400/70" />
                    )}
                  </div>
                  <div className="p-3 sm:p-4 space-y-1">
                    <h3
                      className="text-xs sm:text-sm font-black text-white line-clamp-1"
                      style={{
                        fontFamily: getFontCss(node.font_family) || "var(--alv-font-catalog)",
                      }}
                    >
                      {node.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 line-clamp-1">
                      {cleanPublicDescription(node.description, "Entrega inmediata")}
                    </p>
                  </div>
                </div>

                <div className="px-3 pb-3 sm:px-4 sm:pb-4 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                  <span className="text-xs sm:text-sm font-black text-sky-300 truncate">
                    {formatMoney(node.price_usd, activeCurrency)}
                  </span>
                  <button
                    type="button"
                    disabled={node.stock_available !== null && node.stock_available <= 0}
                    onClick={() => setCheckoutItem(node)}
                    className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-2.5 sm:px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-40"
                  >
                    <ShoppingCart className="h-3 w-3" /> Comprar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CheckoutModal item={checkoutItem} onClose={() => setCheckoutItem(null)} />

      <MaintenanceAlertModal
        announcement={showMaintenanceModal ? activeMaintenanceAlert : null}
        onClose={() => {
          if (currentAlertDismissKey) {
            setDismissedAlertKeys((prev) => ({ ...prev, [currentAlertDismissKey]: true }));
          }
        }}
      />
    </div>
  );
}
