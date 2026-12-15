"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Flame,
  Key,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import type { RelsProduct, RelsStockData } from "@/lib/integrations/relsstore";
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

export default function RelsStoreSubpage() {
  const { branding, refreshGlobalConfig } = useApp();
  const [giftMsgDraft, setGiftMsgDraft] = useState(
    branding.default_gift_message || "Gracias por tu compra en ALV SHOP"
  );
  const [allowResellerMsg, setAllowResellerMsg] = useState(
    branding.allow_reseller_gift_message !== false
  );
  const [savingGiftMsg, setSavingGiftMsg] = useState(false);

  useEffect(() => {
    setGiftMsgDraft(branding.default_gift_message || "Gracias por tu compra en ALV SHOP");
    setAllowResellerMsg(branding.allow_reseller_gift_message !== false);
  }, [branding.default_gift_message, branding.allow_reseller_gift_message]);

  async function saveRelsGiftMessage(e: React.FormEvent) {
    e.preventDefault();
    setSavingGiftMsg(true);
    try {
      const res = await fetch("/api/admin/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...branding,
          default_gift_message: giftMsgDraft.trim().slice(0, 88),
          allow_reseller_gift_message: allowResellerMsg,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo guardar el mensaje");
      await refreshGlobalConfig();
      toast.success("Mensaje de regalo guardado. Reemplazará el mensaje predeterminado del proveedor.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSavingGiftMsg(false);
    }
  }

  const [integration, setIntegration] = useState<IntegrationRow | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [balance, setBalance] = useState<{ saldo: number; moneda: string; nivel: string } | null>(
    null
  );
  const [stock, setStock] = useState<RelsStockData | null>(null);
  const [products, setProducts] = useState<RelsProduct[]>([]);
  const [approvedProducts, setApprovedProducts] = useState<ApprovedProductRow[]>([]);

  // Filtros con distinciones
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<
    "all" | "booyah" | "cajas" | "fragmentos" | "niveles"
  >("all");
  const [levelFilter, setLevelFilter] = useState<"all" | "lvl15" | "no_min">("all");
  const [approvalFilter, setApprovalFilter] = useState<"all" | "approved" | "pending">("all");

  // Atajo rápido en 2 pasos (Categoría -> Paquete), independiente del filtro inferior
  const [summaryTarget, setSummaryTarget] = useState<ApiProductSummaryTarget | null>(null);
  const [quickCategory, setQuickCategory] = useState("");
  const [quickJumpId, setQuickJumpId] = useState("");

  const syncLive = useCallback(async (silent = false) => {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/rels", { method: "PUT" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo consultar Rels Store");
      setBalance(d.balance || null);
      setStock(d.stock || null);
      setProducts(d.productos || []);
      if (!silent) {
        toast.success(`Sincronizado: ${(d.productos || []).length} productos Free Fire disponibles.`);
      }
    } catch (err) {
      if (!silent) toast.error(err instanceof Error ? err.message : "Error al consultar Rels Store");
    } finally {
      setSyncing(false);
    }
  }, []);

  const loadConfig = useCallback(
    async (autoSync = false) => {
      const res = await fetch("/api/admin/rels", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setIntegration(d.integration || null);
        setHasKey(Boolean(d.hasApiKey));
        setApprovedProducts(d.approvedProducts || []);
        if (autoSync && d.hasApiKey && d.integration?.is_active) {
          void syncLive(true);
        }
      }
    },
    [syncLive]
  );

  useEffect(() => {
    void loadConfig(true);
  }, [loadConfig]);

  async function saveConfig(payload: { apiKey?: string; isActive?: boolean }) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/rels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success("Configuración de Rels Store guardada.");
      if (payload.apiKey) setKeyInput("");
      await loadConfig(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleApprove(p: RelsProduct, nextApproved: boolean) {
    const res = await fetch("/api/admin/rels", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        external_product_id: p.id,
        name: p.nombre,
        section: p.seccion,
        provider_price: p.precio,
        provider_currency: p.moneda,
        meta: {
          porCantidad: p.porCantidad,
          campos: p.campos,
          nivelMinimoCuenta: p.nivelMinimoCuenta,
          regiones: p.regiones,
          unaVezPorCuenta: p.unaVezPorCuenta,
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
        ? `"${p.nombre}" aprobado. Ya puedes ubicarlo en Catálogo.`
        : `"${p.nombre}" retirado de aprobados.`
    );
    await loadConfig(false);
    if (summaryTarget && summaryTarget.externalProductId === p.id) {
      setSummaryTarget({ ...summaryTarget, isApproved: nextApproved });
    }
  }

  const approvedSet = useMemo(
    () => new Set(approvedProducts.filter((a) => a.is_approved).map((a) => a.external_product_id)),
    [approvedProducts]
  );

  const quickCategoryProducts = useMemo(() => {
    if (!quickCategory) return [];
    return products.filter((p) => {
      const lower = p.nombre.toLowerCase();
      if (quickCategory === "booyah") return lower.includes("booya");
      if (quickCategory === "cajas") return lower.includes("caja");
      if (quickCategory === "fragmentos") return lower.includes("fragmento") && !lower.includes("caja");
      if (quickCategory === "niveles") return p.seccion.toLowerCase() === "niveles";
      return false;
    });
  }, [products, quickCategory]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const isApproved = approvedSet.has(p.id);
      if (approvalFilter === "approved" && !isApproved) return false;
      if (approvalFilter === "pending" && isApproved) return false;

      const lower = p.nombre.toLowerCase();
      if (kindFilter === "booyah" && !lower.includes("booya")) return false;
      if (kindFilter === "cajas" && !lower.includes("caja")) return false;
      if (kindFilter === "fragmentos" && (!lower.includes("fragmento") || lower.includes("caja"))) {
        return false;
      }
      if (kindFilter === "niveles" && p.seccion.toLowerCase() !== "niveles") return false;

      if (levelFilter === "lvl15" && !(p.nivelMinimoCuenta && p.nivelMinimoCuenta >= 15)) {
        return false;
      }
      if (levelFilter === "no_min" && p.nivelMinimoCuenta) return false;

      if (search.trim()) {
        return lower.includes(search.trim().toLowerCase());
      }
      return true;
    });
  }, [products, approvedSet, approvalFilter, kindFilter, levelFilter, search]);

  function openSummaryForProduct(p: RelsProduct) {
    setSummaryTarget({
      provider: "rels_store",
      externalProductId: p.id,
      name: p.nombre,
      section: p.seccion,
      price: p.precio,
      currency: p.moneda || "USD",
      categoryLabel: "Free Fire · Regalos",
      region: (p.regiones || ["SAC", "US"]).join(" / "),
      isApproved: approvedSet.has(p.id),
      meta: {
        porCantidad: p.porCantidad,
        campos: p.campos,
        nivelMinimoCuenta: p.nivelMinimoCuenta,
        regiones: p.regiones,
        unaVezPorCuenta: p.unaVezPorCuenta,
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/integraciones"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a 5.13 Integraciones
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0066FF]/20 border border-sky-400/40 flex items-center justify-center">
              <Flame className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                Rels Store · Free Fire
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
                https://app.relsstore.pe/api/v1 · Exclusiva para Pases, Cajas, Fragmentos y Validador ID Free Fire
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
            className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Actualizar Stock y Productos
          </button>
        </div>
      </div>

      {/* Mensaje de Regalo Personalizado (reemplaza el mensaje predeterminado del proveedor) */}
      <form
        onSubmit={saveRelsGiftMessage}
        className="alv-card rounded-2xl p-4 border border-amber-500/30 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white">
              Mensaje de Regalo Predeterminado (Evita el mensaje de la otra página)
            </h2>
            <p className="text-xs text-slate-400">
              Este texto siempre se enviará en cada regalo si el cliente o revendedor no escribe uno propio.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={allowResellerMsg}
              onChange={(e) => setAllowResellerMsg(e.target.checked)}
              className="h-4 w-4 accent-[#0066FF]"
            />
            <span>Permitir personalizar a revendedores y clientes</span>
          </label>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            maxLength={88}
            required
            value={giftMsgDraft}
            onChange={(e) => setGiftMsgDraft(e.target.value.slice(0, 88))}
            placeholder="Ej: Gracias por tu compra en ALV SHOP"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={savingGiftMsg}
            className="rounded-xl alv-glow-btn px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50 shrink-0"
          >
            {savingGiftMsg ? "Guardando..." : "Guardar Mensaje"}
          </button>
        </div>
      </form>

      {/* Saldo + Stock en vivo por región */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="alv-card rounded-2xl p-4 border border-sky-500/25">
          <p className="text-[11px] text-slate-400">Saldo Rels Store</p>
          <p className="text-xl font-black text-sky-300">
            {balance ? `$${Number(balance.saldo).toFixed(2)} ${balance.moneda}` : "—"}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Productos filtrados: <strong>{products.length}</strong> · Aprobados:{" "}
            <strong className="text-emerald-400">{approvedSet.size}</strong>
          </p>
        </div>

        {(stock?.regiones || []).map((r) => (
          <div key={r.region} className="alv-card rounded-2xl p-4 space-y-2 border border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <strong className="text-white">
                {r.nombre} ({r.region})
              </strong>
              <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                {r.estado}
              </span>
            </div>
            {r.alcanza ? (
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <div className="rounded-lg bg-[#0D1117] py-1.5">
                  <p className="font-black text-sky-300">{r.alcanza.pases}</p>
                  <p className="text-[10px] text-slate-400">Pases</p>
                </div>
                <div className="rounded-lg bg-[#0D1117] py-1.5">
                  <p className="font-black text-amber-300">{r.alcanza.cajas}</p>
                  <p className="text-[10px] text-slate-400">Cajas</p>
                </div>
                <div className="rounded-lg bg-[#0D1117] py-1.5">
                  <p className="font-black text-emerald-300">{r.alcanza.fragmentos}</p>
                  <p className="text-[10px] text-slate-400">Fragmentos</p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">Sin stock disponible en esta región.</p>
            )}
          </div>
        ))}
      </div>

      {/* Atajo Rápido en 2 pasos (Categoría Free Fire -> Paquete) independiente del filtro de abajo */}
      <section className="alv-card rounded-2xl p-4 border border-sky-500/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> Atajo Rápido · 1) Categoría FF → 2) Paquete
            </h2>
            <span className="rounded-full bg-sky-500/15 border border-sky-500/35 px-2 py-0.5 text-[10px] font-bold text-sky-300">
              SOLO RELS STORE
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
              1. Elige la categoría Free Fire
            </label>
            <select
              value={quickCategory}
              onChange={(e) => {
                setQuickCategory(e.target.value);
                setQuickJumpId("");
              }}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="">Selecciona una categoría...</option>
              <option value="booyah">Free Fire · Pase Booyah</option>
              <option value="cajas">Free Fire · Cajas de Fragmentos</option>
              <option value="fragmentos">Free Fire · Fragmentos Evolutivos</option>
              <option value="niveles">Free Fire · Pases de Nivel</option>
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="text-[10px] font-bold uppercase text-slate-400">
              2. Elige el paquete de esa categoría
            </label>
            <select
              value={quickJumpId}
              disabled={!quickCategory}
              onChange={(e) => setQuickJumpId(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-45"
            >
              <option value="">
                {quickCategory
                  ? `Elige un paquete (${quickCategoryProducts.length})...`
                  : "Primero elige una categoría en el paso 1..."}
              </option>
              {quickCategoryProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} — ${p.precio} {p.moneda}
                  {approvedSet.has(p.id) ? " ✓ Aprobado" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              disabled={!quickJumpId}
              onClick={() => {
                const found = quickCategoryProducts.find((p) => p.id === quickJumpId);
                if (found) openSummaryForProduct(found);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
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
            <Key className="h-3.5 w-3.5 text-sky-400" /> Configuración de Clave Privada Rels Store (rels_...)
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
            placeholder="Actualizar clave API (rels_...)"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={saving || !keyInput.trim()}
            onClick={() => void saveConfig({ apiKey: keyInput.trim() })}
            className="rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
          >
            Guardar Clave
          </button>
        </div>
      </details>

      {/* Filtros con distinciones */}
      <section className="alv-card rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar pase, caja o fragmento..."
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>

          <select
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(
                e.target.value as "all" | "booyah" | "cajas" | "fragmentos" | "niveles"
              )
            }
            className="lg:col-span-3 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Tipo: Todos ({products.length})</option>
            <option value="booyah">Pase Booyah</option>
            <option value="cajas">Cajas de Fragmentos</option>
            <option value="fragmentos">Fragmentos Evolutivos</option>
            <option value="niveles">Pases de Nivel (6 al 30)</option>
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as "all" | "lvl15" | "no_min")}
            className="lg:col-span-3 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Requisito de cuenta: Todos</option>
            <option value="lvl15">Exige Nivel 15+ (Regalos)</option>
            <option value="no_min">Sin nivel mínimo (Pases de nivel)</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value as "all" | "approved" | "pending")}
            className="lg:col-span-2 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Estado: Todos</option>
            <option value="approved">Aprobados ({approvedSet.size})</option>
            <option value="pending">Sin aprobar</option>
          </select>
        </div>

        <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#0D1117]">
          {filtered.map((p) => {
            const isApproved = approvedSet.has(p.id);
            const badge = getRechargeTypeBadge("rels_store", p.seccion);
            const reqs = describeApiOrderRequirements("rels_store", p.seccion, {
              campos: p.campos,
              nivelMinimoCuenta: p.nivelMinimoCuenta,
              regiones: p.regiones,
            });
            return (
              <div
                key={p.id}
                className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:bg-slate-900/40 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-white">{p.nombre}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 mr-1">
                      Costo: <strong className="text-sky-300">${p.precio} {p.moneda}</strong>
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
                      href={`/admin/catalogo?api=rels_store&product=${encodeURIComponent(p.id)}`}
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
      </section>

      <ApiProductSummaryModal
        product={summaryTarget}
        onClose={() => setSummaryTarget(null)}
        onToggleApprove={() => {
          if (!summaryTarget) return;
          const found = products.find((p) => p.id === summaryTarget.externalProductId);
          if (found) void toggleApprove(found, !summaryTarget.isApproved);
        }}
      />
    </div>
  );
}
