"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Gamepad2,
  Key,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { RaCatalogProduct } from "@/lib/integrations/recargasamerica";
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

export default function RecargasAmericaSubpage() {
  const [integration, setIntegration] = useState<IntegrationRow | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [wallet, setWallet] = useState<{ balance: number; currency: string } | null>(null);
  const [products, setProducts] = useState<RaCatalogProduct[]>([]);
  const [approvedProducts, setApprovedProducts] = useState<ApprovedProductRow[]>([]);

  // Filtros avanzados con distinciones
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "recharge" | "pin">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [reqFilter, setReqFilter] = useState<
    "all" | "single_id" | "multi_field" | "email" | "no_input"
  >("all");
  const [approvalFilter, setApprovalFilter] = useState<"all" | "approved" | "pending">("all");

  // Atajo rápido de Resumen en 2 pasos (100% independiente del filtro de abajo)
  const [summaryTarget, setSummaryTarget] = useState<ApiProductSummaryTarget | null>(null);
  const [quickGame, setQuickGame] = useState("");
  const [quickJumpId, setQuickJumpId] = useState("");

  const syncLive = useCallback(async (silent = false) => {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/recargas-america", { method: "PUT" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo consultar RecargasAmérica");
      setWallet(d.wallet || null);
      setProducts(d.products || []);
      if (!silent) {
        toast.success(`Catálogo sincronizado: ${(d.products || []).length} productos disponibles.`);
      }
    } catch (err) {
      if (!silent) toast.error(err instanceof Error ? err.message : "Error al consultar");
    } finally {
      setSyncing(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    const res = await fetch("/api/admin/recargas-america", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setIntegration(d.integration || null);
      setHasKey(Boolean(d.hasApiKey));
      setApprovedProducts(d.approvedProducts || []);
      if (d.hasApiKey && d.integration?.is_active) {
        void syncLive(true);
      }
    }
  }, [syncLive]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  async function saveConfig(payload: { apiKey?: string; isActive?: boolean }) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/recargas-america", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success("Configuración de RecargasAmérica guardada.");
      if (payload.apiKey) setKeyInput("");
      await loadConfig();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleApprove(p: RaCatalogProduct, nextApproved: boolean) {
    const res = await fetch("/api/admin/recargas-america", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        external_product_id: String(p.id),
        name: p.name,
        section: p.type || "recharge",
        provider_price: p.price,
        meta: {
          sku: p.sku,
          type: p.type,
          required_fields: p.required_fields || [],
          field_options: p.field_options || {},
          categories: p.categories || [],
        },
        is_approved: nextApproved,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo actualizar aprobación");
      return;
    }
    toast.success(
      nextApproved
        ? `"${p.name}" aprobado. Ya puedes configurarlo en Catálogo.`
        : `"${p.name}" retirado de aprobados.`
    );
    await loadConfig();
    if (summaryTarget && summaryTarget.externalProductId === String(p.id)) {
      setSummaryTarget({ ...summaryTarget, isApproved: nextApproved });
    }
  }

  const approvedSet = useMemo(
    () => new Set(approvedProducts.filter((a) => a.is_approved).map((a) => a.external_product_id)),
    [approvedProducts]
  );

  const categoriesList = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      for (const c of p.categories || []) {
        if (c.name) map.set(c.name, c.name);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const quickGameProducts = useMemo(() => {
    if (!quickGame) return [];
    return products.filter((p) => (p.categories || []).some((c) => c.name === quickGame));
  }, [products, quickGame]);

  const stats = useMemo(() => {
    const recharges = products.filter((p) => p.type === "recharge").length;
    const pins = products.filter((p) => p.type === "pin").length;
    const multiField = products.filter((p) => (p.required_fields || []).length >= 2).length;
    return { recharges, pins, multiField };
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const idStr = String(p.id);
      const isApproved = approvedSet.has(idStr);
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (approvalFilter === "approved" && !isApproved) return false;
      if (approvalFilter === "pending" && isApproved) return false;
      if (
        categoryFilter !== "all" &&
        !(p.categories || []).some((c) => c.name === categoryFilter)
      ) {
        return false;
      }

      const fields = p.required_fields || [];
      if (reqFilter === "no_input" && fields.length > 0) return false;
      if (reqFilter === "single_id" && fields.length !== 1) return false;
      if (reqFilter === "multi_field" && fields.length < 2) return false;
      if (
        reqFilter === "email" &&
        !fields.some((f) => f.toLowerCase().includes("email") || f.toLowerCase().includes("correo"))
      ) {
        return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.sku || "").toLowerCase().includes(q) ||
          (p.categories || []).some((c) => c.name.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [products, approvedSet, typeFilter, approvalFilter, categoryFilter, reqFilter, search]);

  function openSummaryForProduct(p: RaCatalogProduct) {
    setSummaryTarget({
      provider: "recargas_america",
      externalProductId: String(p.id),
      name: p.name,
      section: p.type || "recharge",
      price: p.price,
      currency: "USD",
      sku: p.sku,
      categoryLabel: (p.categories || []).map((c) => c.name).join(" · ") || null,
      isApproved: approvedSet.has(String(p.id)),
      meta: {
        sku: p.sku,
        type: p.type,
        required_fields: p.required_fields || [],
        field_options: p.field_options || {},
        categories: p.categories || [],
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
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Gamepad2 className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                RecargasAmérica
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    integration?.is_active
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {integration?.is_active ? "HABILITADA" : "DESHABILITADA"}
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                https://panel.recargasamerica.com/api/v1 · Catálogo unificado de Recargas Directas y PINs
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
            onClick={() => void syncLive(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Sincronizar en vivo
          </button>
        </div>
      </div>

      {/* Tarjetas de Resumen Rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="alv-card rounded-2xl p-4 border border-emerald-500/25">
          <p className="text-[11px] text-slate-400">Saldo Disponible</p>
          <p className="text-xl font-black text-emerald-300">
            {wallet ? `$${Number(wallet.balance).toFixed(4)}` : "—"}
          </p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Total Catálogo</p>
          <p className="text-xl font-black text-white">{products.length}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Recargas Directas</p>
          <p className="text-xl font-black text-sky-300">{stats.recharges}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">PINs / Códigos</p>
          <p className="text-xl font-black text-amber-300">{stats.pins}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Aprobados</p>
          <p className="text-xl font-black text-emerald-400">{approvedSet.size}</p>
        </div>
      </div>

      {/* Atajo Rápido en 2 pasos (Juego -> Recarga) independiente del filtro de abajo */}
      <section className="alv-card rounded-2xl p-4 border border-emerald-500/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> Atajo Rápido · 1) Juego → 2) Recarga
            </h2>
            <span className="rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              SOLO RECARGASAMÉRICA
            </span>
          </div>
          <Link
            href="/admin/catalogo"
            className="text-[11px] font-bold text-sky-300 hover:underline inline-flex items-center gap-1"
          >
            Ir a 5.5 Catálogo <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-4">
            <label className="text-[10px] font-bold uppercase text-slate-400">
              1. Elige el juego / servicio
            </label>
            <select
              value={quickGame}
              onChange={(e) => {
                setQuickGame(e.target.value);
                setQuickJumpId("");
              }}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="">Selecciona un juego ({categoriesList.length})...</option>
              {categoriesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="text-[10px] font-bold uppercase text-slate-400">
              2. Elige la recarga o PIN de {quickGame || "ese juego"}
            </label>
            <select
              value={quickJumpId}
              disabled={!quickGame}
              onChange={(e) => setQuickJumpId(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-45"
            >
              <option value="">
                {quickGame
                  ? `Elige una recarga de ${quickGame} (${quickGameProducts.length})...`
                  : "Primero elige un juego en el paso 1..."}
              </option>
              {quickGameProducts.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  [{p.type.toUpperCase()}] {p.name} — ${Number(p.price).toFixed(4)} USD
                  {approvedSet.has(String(p.id)) ? " ✓ Aprobado" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              disabled={!quickJumpId}
              onClick={() => {
                const found = quickGameProducts.find((p) => String(p.id) === quickJumpId);
                if (found) openSummaryForProduct(found);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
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
            <Key className="h-3.5 w-3.5 text-emerald-400" /> Configuración de Clave Privada RecargasAmérica (AES-256-GCM)
          </span>
          <span className={hasKey ? "text-emerald-400" : "text-amber-300"}>
            {hasKey ? "✓ Clave activa" : "Pendiente"}
          </span>
        </summary>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Actualizar clave API (ra_...)"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={saving || !keyInput.trim()}
            onClick={() => void saveConfig({ apiKey: keyInput.trim() })}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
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
              placeholder="Buscar producto, juego o SKU..."
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Todos los juegos ({categoriesList.length})</option>
            {categoriesList.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | "recharge" | "pin")}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Tipo: Todos</option>
            <option value="recharge">Recarga Directa (ID)</option>
            <option value="pin">PIN / Código Digital</option>
          </select>

          <select
            value={reqFilter}
            onChange={(e) =>
              setReqFilter(
                e.target.value as "all" | "single_id" | "multi_field" | "email" | "no_input"
              )
            }
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Requisitos: Todos</option>
            <option value="single_id">Pide 1 dato (ID Jugador)</option>
            <option value="multi_field">Pide 2+ datos (ID + Servidor)</option>
            <option value="email">Pide Correo</option>
            <option value="no_input">Sin datos (PIN directo)</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value as "all" | "approved" | "pending")}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Estado: Todos</option>
            <option value="approved">Solo Aprobados ({approvedSet.size})</option>
            <option value="pending">Sin aprobar</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Mostrando <strong className="text-white">{filtered.length}</strong> de {products.length} productos
          </span>
          {(search || typeFilter !== "all" || categoryFilter !== "all" || reqFilter !== "all" || approvalFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
                setCategoryFilter("all");
                setReqFilter("all");
                setApprovalFilter("all");
              }}
              className="text-sky-400 hover:underline font-bold"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {syncing && products.length === 0 ? (
          <div className="py-12 text-center text-emerald-400 flex items-center justify-center gap-2 text-xs">
            <Loader2 className="h-5 w-5 animate-spin" /> Consultando catálogo en vivo...
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#0D1117] max-h-[560px] overflow-y-auto">
            {filtered.slice(0, 150).map((p) => {
              const idStr = String(p.id);
              const isApproved = approvedSet.has(idStr);
              const badge = getRechargeTypeBadge("recargas_america", p.type);
              const reqs = describeApiOrderRequirements("recargas_america", p.type, {
                type: p.type,
                required_fields: p.required_fields || [],
                field_options: p.field_options || {},
              });
              return (
                <div
                  key={p.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:bg-slate-900/40 transition"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-white">{p.name}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {(p.categories || []).slice(0, 2).map((c) => (
                        <span key={c.id} className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {c.name}
                        </span>
                      ))}
                      <span className="font-mono text-[10px] text-slate-500">{p.sku}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 mr-1">
                        Costo: <strong className="text-emerald-300">${Number(p.price).toFixed(4)} USD</strong>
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
                      onClick={() => openSummaryForProduct(p)}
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
                        href={`/admin/catalogo?api=recargas_america&product=${encodeURIComponent(idStr)}`}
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
        )}
      </section>

      <ApiProductSummaryModal
        product={summaryTarget}
        onClose={() => setSummaryTarget(null)}
        onToggleApprove={() => {
          if (!summaryTarget) return;
          const found = products.find((p) => String(p.id) === summaryTarget.externalProductId);
          if (found) void toggleApprove(found, !summaryTarget.isApproved);
        }}
      />
    </div>
  );
}
