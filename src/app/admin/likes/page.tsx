"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Flame,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

interface LikesPkg {
  id: string;
  name: string;
  category_group?: string;
  subtitle?: string | null;
  likes_amount: number;
  price_usd: string | number;
  is_active: boolean;
  sort_order: number;
}

export default function AdminLikesPage() {
  const { refreshGlobalConfig } = useApp();
  const [packages, setPackages] = useState<LikesPkg[]>([]);
  const [layout, setLayout] = useState<"grid" | "row">("grid");
  const [loading, setLoading] = useState(true);
  const [savingLayout, setSavingLayout] = useState(false);

  // Formulario nuevo/editar paquete
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [categoryGroup, setCategoryGroup] = useState("Likes Básicos (200 x día)");
  const [subtitle, setSubtitle] = useState("");
  const [likesAmount, setLikesAmount] = useState("2000");
  const [priceUsd, setPriceUsd] = useState("1.50");
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");
  const [savingPkg, setSavingPkg] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/likes", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setPackages(d.packages || []);
      setLayout(d.likesLayout === "row" ? "row" : "grid");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function changeLayout(next: "grid" | "row") {
    setSavingLayout(true);
    try {
      const res = await fetch("/api/admin/likes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ likesLayout: next }),
      });
      if (!res.ok) throw new Error("No se pudo cambiar el diseño");
      setLayout(next);
      await refreshGlobalConfig();
      toast.success(
        next === "row"
          ? "Vista de Likes cambiada a Filas (Lista)."
          : "Vista de Likes cambiada a Columnas (Cuadrícula)."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingLayout(false);
    }
  }

  function startEdit(p: LikesPkg) {
    setEditingId(p.id);
    setName(p.name);
    setCategoryGroup(p.category_group || "Likes Básicos (200 x día)");
    setSubtitle(p.subtitle || "");
    setLikesAmount(String(p.likes_amount));
    setPriceUsd(String(p.price_usd));
    setIsActive(p.is_active);
    setSortOrder(String(p.sort_order || 0));
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setSubtitle("");
    setLikesAmount("2000");
    setPriceUsd("1.50");
    setIsActive(true);
    setSortOrder("0");
  }

  async function savePackage(e: React.FormEvent) {
    e.preventDefault();
    setSavingPkg(true);
    try {
      const res = await fetch("/api/admin/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          name: name.trim(),
          category_group: categoryGroup.trim() || "Likes Básicos",
          subtitle: subtitle.trim(),
          likes_amount: Number(likesAmount),
          price_usd: Number(priceUsd),
          is_active: isActive,
          sort_order: Number(sortOrder) || 0,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success(editingId ? "Paquete actualizado." : "Paquete de Likes creado.");
      resetForm();
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingPkg(false);
    }
  }

  async function deletePackage(id: string) {
    const res = await fetch(`/api/admin/likes?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Paquete eliminado.");
      await loadData();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Flame className="h-6 w-6 text-amber-400" />
          5.17 Configuración de Likes Free Fire
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Elige si los paquetes de Likes se muestran en filas o en columnas y administra tus grupos (Likes Básicos, Likes Premium, etc.).
        </p>
      </div>

      {/* Selector de Diseño: Filas vs Columnas */}
      <section className="alv-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-black text-white">Modo de visualización en la tienda (/likes)</h2>
          <p className="text-xs text-slate-400">
            Cambia al instante entre cuadrícula por columnas o lista en filas horizontales.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            disabled={savingLayout}
            onClick={() => void changeLayout("grid")}
            className={cn(
              "rounded-xl px-4 py-2.5 text-xs font-extrabold border flex items-center gap-2 transition",
              layout === "grid"
                ? "bg-[#0066FF] border-[#0066FF] text-white"
                : "bg-[#0D1117] border-slate-800 text-slate-300 hover:text-white"
            )}
          >
            <LayoutGrid className="h-4 w-4" /> Por Columnas
          </button>
          <button
            type="button"
            disabled={savingLayout}
            onClick={() => void changeLayout("row")}
            className={cn(
              "rounded-xl px-4 py-2.5 text-xs font-extrabold border flex items-center gap-2 transition",
              layout === "row"
                ? "bg-[#0066FF] border-[#0066FF] text-white"
                : "bg-[#0D1117] border-slate-800 text-slate-300 hover:text-white"
            )}
          >
            <List className="h-4 w-4" /> En Filas
          </button>
        </div>
      </section>

      {/* Formulario Crear / Editar Paquete */}
      <form onSubmit={savePackage} className="alv-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-white flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-sky-400" />
            {editingId ? "Editar Paquete de Likes" : "Nuevo Paquete de Likes"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-slate-400 hover:text-white"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-300">Grupo / Categoría</label>
            <input
              type="text"
              value={categoryGroup}
              onChange={(e) => setCategoryGroup(e.target.value)}
              placeholder="Ej: Likes Básicos (200 x día) o Likes Premium (2,000 x día)"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Nombre del Paquete *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: 6,000 x mes / 2k / 14k / 30k"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Descripción corta (opcional)</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ej: Entrega diaria automática"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Cantidad de Likes *</label>
            <input
              type="number"
              min={1}
              required
              value={likesAmount}
              onChange={(e) => setLikesAmount(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Precio (USD) *</label>
            <input
              type="number"
              step="0.01"
              min={0.01}
              required
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="text-xs font-semibold text-slate-300">Orden</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-200 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#0066FF]"
              />
              Activo
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPkg}
          className="rounded-xl alv-glow-btn px-5 py-2.5 text-xs font-extrabold text-white inline-flex items-center gap-2 disabled:opacity-50"
        >
          {savingPkg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {editingId ? "Guardar Cambios" : "Crear Paquete de Likes"}
        </button>
      </form>

      {/* Lista de Paquetes */}
      <section className="alv-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-black text-white">Paquetes Configurados ({packages.length})</h2>
        {loading ? (
          <div className="py-8 flex justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando...
          </div>
        ) : (
          <div className="space-y-2">
            {packages.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {p.category_group || "Likes"}
                    </span>
                    <span className="text-sm font-black text-white">{p.name}</span>
                    {!p.is_active && (
                      <span className="text-[10px] text-rose-400 font-bold">(Oculto)</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    +{p.likes_amount.toLocaleString("es")} Likes ·{" "}
                    <strong className="text-emerald-300">${Number(p.price_usd).toFixed(2)} USD</strong>
                    {p.subtitle ? ` · ${p.subtitle}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="rounded-lg bg-sky-500/15 border border-sky-500/30 px-3 py-1.5 text-xs font-bold text-sky-300"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePackage(p.id)}
                    className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-1.5 text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
