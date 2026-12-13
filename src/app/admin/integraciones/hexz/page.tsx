"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Key,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { HexzCatalogItem, HexzLikesOptions } from "@/lib/integrations/hexz";
import { describeApiOrderRequirements } from "@/lib/integrations/requirements";
import {
  ApiProductSummaryModal,
  getRechargeTypeBadge,
  type ApiProductSummaryTarget,
} from "@/components/admin/ApiProductSummaryModal";

interface IntegrationRow {
  id: string;
  name: string;
  is_active: boolean;
  last_status: string | null;
}

interface ApprovedProductRow {
  id: string;
  provider: string;
  external_product_id: string;
  name: string;
  section: string;
  provider_price: number;
  provider_currency: string;
  meta: Record<string, unknown>;
  is_approved: boolean;
}

const QUICK_HEXZ_GAMES = [
  "Free Fire",
  "Roblox",
  "Mobile Legends",
  "Blood Strike",
  "PUBG Mobile",
  "Valorant",
  "Call of Duty Mobile",
  "Genshin Impact",
  "Brawl Stars",
  "Clash Royale",
  "Honor of Kings",
  "Steam",
  "PlayStation",
  "Xbox",
  "Netflix",
  "Spotify",
];

export default function HexzSubpage() {
  const [integration, setIntegration] = useState<IntegrationRow | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [isSandbox, setIsSandbox] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [balance, setBalance] = useState<{
    available_balance: string;
    held_balance: string;
    currency: string;
  } | null>(null);
  const [likesOpts, setLikesOpts] = useState<HexzLikesOptions | null>(null);
  const [items, setItems] = useState<HexzCatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [approvedProducts, setApprovedProducts] = useState<ApprovedProductRow[]>([]);

  // Filtros servidor + cliente con distinciones claras
  const [search, setSearch] = useState("Free Fire");
  const [section, setSection] = useState("all");
  const [region, setRegion] = useState("");
  const [reqFilter, setReqFilter] = useState<
    "all" | "single_field" | "multi_field" | "gift_message" | "no_target"
  >("all");
  const [stockFilter, setStockFilter] = useState<"all" | "in_stock" | "out_of_stock">("all");
  const [approvalFilter, setApprovalFilter] = useState<"all" | "approved" | "pending">("all");

  // Atajo rápido de resumen en 2 pasos (100% independiente de los filtros de abajo)
  const [summaryTarget, setSummaryTarget] = useState<ApiProductSummaryTarget | null>(null);
  const [quickGame, setQuickGame] = useState("");
  const [quickGameItems, setQuickGameItems] = useState<HexzCatalogItem[]>([]);
  const [quickGameLoading, setQuickGameLoading] = useState(false);
  const [quickJumpId, setQuickJumpId] = useState("");

  async function loadQuickGameProducts(gameName: string) {
    setQuickGame(gameName);
    setQuickJumpId("");
    if (!gameName) {
      setQuickGameItems([]);
      return;
    }
    setQuickGameLoading(true);
    try {
      const res = await fetch("/api/admin/hexz", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: gameName, limit: 150 }),
      });
      const d = await res.json();
      if (res.ok) {
        setQuickGameItems(d.items || []);
      }
    } finally {
      setQuickGameLoading(false);
    }
  }

  const fetchCatalog = useCallback(
    async (
      opts: {
        q?: string;
        section?: string;
        region?: string;
        cursor?: string | null;
        silent?: boolean;
      } = {}
    ) => {
      setSyncing(true);
      try {
        const res = await fetch("/api/admin/hexz", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            q: (opts.q ?? search).trim() || undefined,
            section: (opts.section ?? section) !== "all" ? opts.section ?? section : undefined,
            region: (opts.region ?? region) || undefined,
            limit: 80,
            cursor: opts.cursor || undefined,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || "No se pudo consultar Hexz");
        setBalance(d.balance || null);
        setLikesOpts(d.likesOptions || null);
        setItems((prev) => (opts.cursor ? [...prev, ...(d.items || [])] : d.items || []));
        setTotal(d.pagination?.total ?? (d.items || []).length);
        setNextCursor(d.pagination?.next_cursor || null);
        if (!opts.silent) {
          toast.success(
            `Hexz sincronizado · ${d.pagination?.total ?? (d.items || []).length} productos encontrados.`
          );
        }
      } catch (err) {
        if (!opts.silent) toast.error(err instanceof Error ? err.message : "Error al consultar Hexz");
      } finally {
        setSyncing(false);
      }
    },
    [search, section, region]
  );

  const loadConfig = useCallback(async (autoFetch = false) => {
    const res = await fetch("/api/admin/hexz", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setIntegration(d.integration || null);
      setHasKey(Boolean(d.hasApiKey));
      setIsSandbox(Boolean(d.isSandbox));
      setApprovedProducts(d.approvedProducts || []);
      if (autoFetch && d.hasApiKey && d.integration?.is_active) {
        void fetchCatalog({ q: "Free Fire", section: "all", region: "", silent: true });
      }
    }
  }, [fetchCatalog]);

  useEffect(() => {
    void loadConfig(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveConfig(payload: { apiKey?: string; isActive?: boolean }) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/hexz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success("Configuración de Hexz Recargas guardada.");
      if (payload.apiKey) setKeyInput("");
      await loadConfig(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleApprove(p: HexzCatalogItem, nextApproved: boolean) {
    const res = await fetch("/api/admin/hexz", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        external_product_id: p.product_id,
        name: p.name,
        section: p.section || p.type || "recharge",
        provider_price: Number(p.price || 0),
        provider_currency: p.currency || "USD",
        meta: {
          sku: p.sku,
          family_id: p.family_id,
          family_name: p.family_name,
          region: p.region,
          type: p.type,
          section: p.section,
          requires_target: p.requires_target,
          target_fields: p.target_fields || [],
          target_schema: p.target_schema || [],
          min_quantity: p.min_quantity,
          max_quantity: p.max_quantity,
          accepts_gift_message: p.accepts_gift_message,
          in_stock: p.in_stock,
          available_stock: p.available_stock,
          stock_by_region: p.stock_by_region,
          logo_url: p.logo_url,
        },
        is_approved: nextApproved,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Error al aprobar producto");
      return;
    }
    toast.success(
      nextApproved
        ? `"${p.name}" aprobado. Listo para configurar en Catálogo.`
        : `"${p.name}" retirado de aprobados.`
    );
    await loadConfig(false);
    if (summaryTarget && summaryTarget.externalProductId === p.product_id) {
      setSummaryTarget({ ...summaryTarget, isApproved: nextApproved });
    }
  }

  const approvedSet = useMemo(
    () => new Set(approvedProducts.filter((a) => a.is_approved).map((a) => a.external_product_id)),
    [approvedProducts]
  );

  const filtered = useMemo(() => {
    return items.filter((p) => {
      const isApproved = approvedSet.has(p.product_id);
      if (approvalFilter === "approved" && !isApproved) return false;
      if (approvalFilter === "pending" && isApproved) return false;
      if (stockFilter === "in_stock" && !p.in_stock) return false;
      if (stockFilter === "out_of_stock" && p.in_stock) return false;

      const fieldCount = (p.target_schema?.length || p.target_fields?.length || 0);
      if (reqFilter === "no_target" && (p.requires_target || fieldCount > 0)) return false;
      if (reqFilter === "single_field" && fieldCount !== 1) return false;
      if (reqFilter === "multi_field" && fieldCount < 2) return false;
      if (reqFilter === "gift_message" && !p.accepts_gift_message) return false;

      return true;
    });
  }, [items, approvedSet, approvalFilter, stockFilter, reqFilter]);

  function openSummaryForItem(p: HexzCatalogItem) {
    setSummaryTarget({
      provider: "hexz",
      externalProductId: p.product_id,
      name: p.name,
      section: p.section || p.type || "recharge",
      price: p.price,
      currency: p.currency || "USD",
      sku: p.sku,
      categoryLabel: p.family_name,
      region: p.region,
      inStock: p.in_stock,
      availableStock: p.available_stock,
      isApproved: approvedSet.has(p.product_id),
      meta: {
        sku: p.sku,
        family_id: p.family_id,
        family_name: p.family_name,
        region: p.region,
        type: p.type,
        section: p.section,
        requires_target: p.requires_target,
        target_fields: p.target_fields || [],
        target_schema: p.target_schema || [],
        min_quantity: p.min_quantity,
        max_quantity: p.max_quantity,
        accepts_gift_message: p.accepts_gift_message,
        in_stock: p.in_stock,
        available_stock: p.available_stock,
        stock_by_region: p.stock_by_region,
        logo_url: p.logo_url,
      },
    });
  }

  return (
    <div className="space-y-6">
      {/* Cabecera aislada */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/integraciones"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a 5.13 Integraciones
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center">
              <Layers className="h-5 w-5 text-violet-300" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white flex flex-wrap items-center gap-2">
                Hexz Recargas
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    integration?.is_active
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {integration?.is_active ? "HABILITADA" : "DESHABILITADA"}
                </span>
                {hasKey && (
                  <span className="rounded-full bg-violet-500/15 border border-violet-400/30 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                    {isSandbox ? "SANDBOX" : "LIVE HMAC-SHA256"}
                  </span>
                )}
              </h1>
              <p className="text-xs text-slate-400">
                https://distribution.hexzrecargas.com/api/v1 · Catálogo Global (9,600+), EVO y Likes Free Fire
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              disabled={saving}
              checked={Boolean(integration?.is_active)}
              onChange={(e) => void saveConfig({ isActive: e.target.checked })}
            />
            <span>Habilitar API</span>
          </label>
          <button
            type="button"
            disabled={syncing || !hasKey}
            onClick={() => void fetchCatalog({ cursor: null })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Consultar en vivo
          </button>
        </div>
      </div>

      {/* Tarjetas de Resumen + Likes FF */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="alv-card rounded-2xl p-4 border border-violet-500/25">
          <p className="text-[11px] text-slate-400">Saldo Disponible</p>
          <p className="text-xl font-black text-violet-300">
            {balance ? `$${balance.available_balance}` : "—"}
          </p>
          {balance && (
            <p className="text-[10px] text-slate-500">Retenido: ${balance.held_balance} USD</p>
          )}
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Coincidencias Actuales</p>
          <p className="text-xl font-black text-white">{total}</p>
          <p className="text-[10px] text-slate-500">Cargados en vista: {items.length}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Aprobados en Catálogo</p>
          <p className="text-xl font-black text-emerald-400">{approvedSet.size}</p>
        </div>
        <div className="alv-card rounded-2xl p-4 border border-amber-500/25">
          <p className="text-[11px] text-amber-300 font-bold">Likes Free Fire (/likes)</p>
          <p className="text-sm font-black text-white mt-0.5">
            {likesOpts ? `$${likesOpts.price_per_100} / 100 likes` : "Conectado"}
          </p>
          <p className="text-[10px] text-slate-400">
            {likesOpts
              ? `${likesOpts.regions.length} regiones · ${likesOpts.daily_estimate.min}-${likesOpts.daily_estimate.max}/día`
              : "ID (6-13 dígitos) + Región"}
          </p>
        </div>
      </div>

      {/* Atajo Rápido en 2 pasos (Juego -> Recarga) independiente del filtro de abajo */}
      <section className="alv-card rounded-2xl p-4 border border-violet-500/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> Atajo Rápido · 1) Juego → 2) Recarga
            </h2>
            <span className="rounded-full bg-violet-500/15 border border-violet-500/35 px-2 py-0.5 text-[10px] font-bold text-violet-300">
              SOLO HEXZ RECARGAS
            </span>
          </div>
          <Link
            href="/admin/catalogo"
            className="text-[11px] font-bold text-emerald-300 hover:underline inline-flex items-center gap-1"
          >
            Ir a 5.5 Catálogo <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-4">
            <label className="text-[10px] font-bold uppercase text-slate-400">
              1. Elige el juego / plataforma
            </label>
            <select
              value={quickGame}
              onChange={(e) => void loadQuickGameProducts(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="">Selecciona un juego (Roblox, Free Fire...)...</option>
              {QUICK_HEXZ_GAMES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="text-[10px] font-bold uppercase text-slate-400">
              2. Elige la recarga de {quickGame || "ese juego"}
            </label>
            <select
              value={quickJumpId}
              disabled={!quickGame || quickGameLoading}
              onChange={(e) => setQuickJumpId(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-45"
            >
              <option value="">
                {quickGameLoading
                  ? `Cargando recargas de ${quickGame}...`
                  : quickGame
                  ? `Elige una recarga de ${quickGame} (${quickGameItems.length})...`
                  : "Primero elige un juego en el paso 1..."}
              </option>
              {quickGameItems.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  [{p.section.toUpperCase()} · {p.region}] {p.name} — ${p.price} {p.currency}
                  {approvedSet.has(p.product_id) ? " ✓ Aprobado" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              disabled={!quickJumpId}
              onClick={() => {
                const found = quickGameItems.find((p) => p.product_id === quickJumpId);
                if (found) openSummaryForItem(found);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
            >
              <ClipboardList className="h-3.5 w-3.5" /> Ver Resumen
            </button>
          </div>
        </div>
      </section>

      {/* Clave privada */}
      <details className="alv-card rounded-2xl p-4 border border-slate-800">
        <summary className="cursor-pointer text-xs font-bold text-slate-200 flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <Key className="h-3.5 w-3.5 text-violet-400" /> Configuración de Llave Privada Hexz (hxd_live_... o hxd_test_...)
          </span>
          <span className={hasKey ? "text-emerald-400" : "text-amber-300"}>
            {hasKey ? "✓ Firma HMAC-SHA256 activa" : "Pendiente"}
          </span>
        </summary>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Actualizar llave Hexz (hxd_live_... o hxd_test_...)"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={saving || !keyInput.trim()}
            onClick={() => void saveConfig({ apiKey: keyInput.trim() })}
            className="rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
          >
            Guardar Clave
          </button>
        </div>
      </details>

      {/* Filtros avanzados con distinciones */}
      <section className="alv-card rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void fetchCatalog({ cursor: null });
                }
              }}
              placeholder="Buscar juego, producto o SKU (Enter para buscar)..."
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>

          <select
            value={section}
            onChange={(e) => {
              setSection(e.target.value);
              void fetchCatalog({ section: e.target.value, cursor: null });
            }}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Tipo: Todas secciones</option>
            <option value="recharge">Recarga Directa (ID)</option>
            <option value="evo">Regalo EVO Free Fire</option>
            <option value="pass">Pases / Membresías</option>
            <option value="pin">PIN / Código Digital</option>
            <option value="gift_card">Gift Cards</option>
          </select>

          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              void fetchCatalog({ region: e.target.value, cursor: null });
            }}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="">Región: Todas</option>
            <option value="LATAM">LATAM / Sur</option>
            <option value="US">US / Latam Norte</option>
            <option value="BR">Brasil (BR)</option>
            <option value="GLOBAL">GLOBAL</option>
            <option value="NA">Norteamérica (NA)</option>
            <option value="EU">Europa (EU)</option>
            <option value="MX">México (MX)</option>
          </select>

          <select
            value={reqFilter}
            onChange={(e) =>
              setReqFilter(
                e.target.value as
                  | "all"
                  | "single_field"
                  | "multi_field"
                  | "gift_message"
                  | "no_target"
              )
            }
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Requisitos: Todos</option>
            <option value="single_field">Pide 1 dato (ID / Usuario)</option>
            <option value="multi_field">Pide 2+ datos (ID + Zona)</option>
            <option value="gift_message">Admite Nota de Regalo</option>
            <option value="no_target">No pide datos (PIN / Gift)</option>
          </select>

          <div className="lg:col-span-2 flex gap-1.5">
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as "all" | "in_stock" | "out_of_stock")}
              className="flex-1 min-w-0 rounded-xl bg-[#0D1117] border border-slate-800 px-2 py-2 text-xs text-white"
            >
              <option value="all">Stock: Todos</option>
              <option value="in_stock">En stock</option>
              <option value="out_of_stock">Agotados</option>
            </select>
            <select
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value as "all" | "approved" | "pending")}
              className="flex-1 min-w-0 rounded-xl bg-[#0D1117] border border-slate-800 px-2 py-2 text-xs text-white"
            >
              <option value="all">Todos</option>
              <option value="approved">Aprobados</option>
              <option value="pending">Sin aprobar</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Mostrando <strong className="text-white">{filtered.length}</strong> de {items.length} cargados (Total en Hexz para esta búsqueda: <strong>{total}</strong>)
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void fetchCatalog({ cursor: null })}
            className="rounded-lg bg-violet-600/80 hover:bg-violet-600 px-3 py-1 text-white font-bold"
          >
            Aplicar búsqueda en servidor
          </button>
        </div>

        {syncing && items.length === 0 ? (
          <div className="py-12 text-center text-violet-300 flex items-center justify-center gap-2 text-xs">
            <Loader2 className="h-5 w-5 animate-spin" /> Consultando catálogo Hexz (HMAC-SHA256)...
          </div>
        ) : (
          <div className="space-y-3">
            <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#0D1117] max-h-[560px] overflow-y-auto">
              {filtered.map((p) => {
                const isApproved = approvedSet.has(p.product_id);
                const badge = getRechargeTypeBadge("hexz", p.section);
                const reqs = describeApiOrderRequirements("hexz", p.section, {
                  requires_target: p.requires_target,
                  target_fields: p.target_fields,
                  target_schema: p.target_schema,
                  region: p.region,
                  family_name: p.family_name,
                  accepts_gift_message: p.accepts_gift_message,
                  min_quantity: p.min_quantity,
                  max_quantity: p.max_quantity,
                });

                return (
                  <div
                    key={p.product_id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:bg-slate-900/40 transition"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-white">{p.name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {p.family_name}
                        </span>
                        {!p.in_stock && (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            AGOTADO
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 mr-1">
                          Costo: <strong className="text-violet-300">${p.price} {p.currency}</strong>
                          {p.available_stock !== null && ` · Stock: ${p.available_stock}`}
                        </span>
                        {reqs.summaryBadges.map((b, i) => (
                          <span
                            key={i}
                            className="rounded-md bg-sky-500/10 border border-sky-500/25 px-1.5 py-0.5 text-[10px] text-sky-300"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openSummaryForItem(p)}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-sky-300"
                      >
                        <ClipboardList className="h-3.5 w-3.5" /> Resumen
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleApprove(p, !isApproved)}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                          isApproved
                            ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40"
                            : "bg-[#0066FF] hover:bg-blue-600 text-white"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isApproved ? "Aprobado" : "Aprobar"}
                      </button>

                      {isApproved && (
                        <Link
                          href={`/admin/catalogo?api=hexz&product=${encodeURIComponent(p.product_id)}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          Catálogo <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {nextCursor && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => void fetchCatalog({ cursor: nextCursor })}
                className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-bold text-sky-300"
              >
                {syncing ? "Cargando..." : `Cargar más resultados (${items.length} de ${total})`}
              </button>
            )}
          </div>
        )}
      </section>

      <ApiProductSummaryModal
        product={summaryTarget}
        onClose={() => setSummaryTarget(null)}
        onToggleApprove={() => {
          if (!summaryTarget) return;
          const found =
            items.find((p) => p.product_id === summaryTarget.externalProductId) ||
            quickGameItems.find((p) => p.product_id === summaryTarget.externalProductId);
          if (found) void toggleApprove(found, !summaryTarget.isApproved);
        }}
      />
    </div>
  );
}
