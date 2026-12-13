"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Percent, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CUSTOMER_RANKS, RANK_MAP, type CustomerRank } from "@/lib/constants";
import { Modal } from "@/components/ui/Modal";

interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  discount_percent: number | null;
  grants_rank: CustomerRank | null;
  rank_duration_type: "permanent" | "limited" | null;
  rank_duration_days: number | null;
  rank_until: string | null;
  valid_until: string | null;
  max_uses_global: number | null;
  max_uses_per_user: number;
  uses_count: number;
  is_active: boolean;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [enableDiscount, setEnableDiscount] = useState(true);
  const [discountPercent, setDiscountPercent] = useState("10");
  const [enableRank, setEnableRank] = useState(false);
  const [grantsRank, setGrantsRank] = useState<CustomerRank>("cliente_especial");
  const [durationType, setDurationType] = useState<"permanent" | "limited">("limited");
  const [durationDays, setDurationDays] = useState("15");
  const [validUntil, setValidUntil] = useState("");
  const [maxGlobal, setMaxGlobal] = useState("");
  const [maxPerUser, setMaxPerUser] = useState("1");

  const loadCoupons = useCallback(async () => {
    const res = await fetch("/api/admin/coupons", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCoupons(d.coupons || []);
    }
  }, []);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!enableDiscount && !enableRank) {
      toast.error("Habilita al menos un beneficio: Descuento o Rango.");
      return;
    }
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: code.toUpperCase().trim(),
        description: description.trim() || null,
        discount_percent: enableDiscount ? Number(discountPercent) : null,
        grants_rank: enableRank ? grantsRank : null,
        rank_duration_type: enableRank ? durationType : null,
        rank_duration_days:
          enableRank && durationType === "limited" ? Number(durationDays) : null,
        valid_until: validUntil ? new Date(validUntil).toISOString() : null,
        max_uses_global: maxGlobal ? Number(maxGlobal) : null,
        max_uses_per_user: Number(maxPerUser) || 1,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo crear el código");
      return;
    }
    toast.success("Código creado exitosamente.");
    setModalOpen(false);
    setCode("");
    await loadCoupons();
  }

  async function toggleActive(c: CouponRow) {
    await fetch("/api/admin/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, is_active: !c.is_active }),
    });
    await loadCoupons();
  }

  async function deleteCoupon(id: string) {
    if (!confirm("¿Eliminar este código?")) return;
    await fetch(`/api/admin/coupons?id=${id}`, { method: "DELETE" });
    await loadCoupons();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">
            5.9 Cupones, Códigos Promocionales y Códigos de Rango
          </h1>
          <p className="text-xs text-slate-400">
            Descuentos (%) y/o asignación automática de cualquiera de los 10 grados (permanente o temporal con reversión transparente)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" /> Crear Código
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {coupons.map((c) => (
          <div key={c.id} className="alv-card rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <code className="text-base font-black text-sky-300">{c.code}</code>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleActive(c)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    c.is_active
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {c.is_active ? "ACTIVO" : "INACTIVO"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCoupon(c.id)}
                  className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {c.discount_percent && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-sky-300 font-bold">
                  <Percent className="h-3.5 w-3.5" /> {c.discount_percent}% Descuento
                </span>
              )}
              {c.grants_rank && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300 font-bold">
                  <Award className="h-3.5 w-3.5" /> {RANK_MAP[c.grants_rank]?.label} (
                  {c.rank_duration_type === "permanent"
                    ? "Permanente"
                    : `${c.rank_duration_days} días`}
                  )
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-400">
              Usos: {c.uses_count} / {c.max_uses_global ?? "∞"} · Máx/usuario: {c.max_uses_per_user} ·{" "}
              {c.valid_until
                ? `Expira: ${new Date(c.valid_until).toLocaleDateString("es")}`
                : "Vigencia indefinida"}
            </p>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nuevo Código Canjeable">
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <input
            type="text"
            required
            placeholder="CÓDIGO (ej: VIP-NAVIDAD)"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 font-mono text-sm text-white"
          />
          <input
            type="text"
            placeholder="Descripción interna"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2 text-white"
          />

          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 space-y-2">
            <label className="flex items-center gap-2 font-bold text-sky-300">
              <input
                type="checkbox"
                checked={enableDiscount}
                onChange={(e) => setEnableDiscount(e.target.checked)}
              />
              <span>Aplicar Descuento en Compras (%)</span>
            </label>
            {enableDiscount && (
              <input
                type="number"
                min="1"
                max="100"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full rounded-lg bg-[#111827] border border-slate-700 px-3 py-1.5 text-white"
              />
            )}
          </div>

          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 space-y-3">
            <label className="flex items-center gap-2 font-bold text-amber-300">
              <input
                type="checkbox"
                checked={enableRank}
                onChange={(e) => setEnableRank(e.target.checked)}
              />
              <span>Otorgar Rango / Grado Especial al canjear</span>
            </label>
            {enableRank && (
              <div className="space-y-2">
                <select
                  value={grantsRank}
                  onChange={(e) => setGrantsRank(e.target.value as CustomerRank)}
                  className="w-full rounded-lg bg-[#111827] border border-slate-700 px-3 py-2 text-white"
                >
                  {CUSTOMER_RANKS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={durationType}
                    onChange={(e) => setDurationType(e.target.value as "permanent" | "limited")}
                    className="rounded-lg bg-[#111827] border border-slate-700 px-3 py-2 text-white"
                  >
                    <option value="limited">Tiempo Limitado</option>
                    <option value="permanent">Permanente</option>
                  </select>
                  {durationType === "limited" && (
                    <input
                      type="number"
                      min="1"
                      max="3650"
                      value={durationDays}
                      onChange={(e) => setDurationDays(e.target.value)}
                      placeholder="Duración en días (ej: 15)"
                      className="rounded-lg bg-[#111827] border border-slate-700 px-3 py-2 text-white"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-400">Expira (vacío = Indefinido)</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#0D1117] border border-slate-800 px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Límite Global</label>
              <input
                type="number"
                min="1"
                value={maxGlobal}
                onChange={(e) => setMaxGlobal(e.target.value)}
                placeholder="Ilimitado"
                className="mt-1 w-full rounded-lg bg-[#0D1117] border border-slate-800 px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Límite por Usuario</label>
              <input
                type="number"
                min="1"
                required
                value={maxPerUser}
                onChange={(e) => setMaxPerUser(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#0D1117] border border-slate-800 px-2.5 py-1.5 text-white"
              />
            </div>
          </div>

          <button type="submit" className="w-full rounded-xl alv-glow-btn py-3 font-extrabold text-white">
            Guardar Código
          </button>
        </form>
      </Modal>
    </div>
  );
}
