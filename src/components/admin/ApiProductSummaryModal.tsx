"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Info,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  describeApiOrderRequirements,
  getProviderLabel,
} from "@/lib/integrations/requirements";

export interface ApiProductSummaryTarget {
  provider: "recargas_america" | "hexz" | "rels_store";
  externalProductId: string;
  name: string;
  section: string;
  price: string | number;
  currency: string;
  sku?: string | null;
  categoryLabel?: string | null;
  region?: string | null;
  inStock?: boolean | null;
  availableStock?: number | null;
  isApproved: boolean;
  meta: Record<string, unknown>;
}

interface ApiProductSummaryModalProps {
  product: ApiProductSummaryTarget | null;
  onClose: () => void;
  onToggleApprove: () => void;
}

export function getRechargeTypeBadge(provider: string, section: string): {
  label: string;
  cls: string;
} {
  const s = section.toLowerCase();
  if (s === "pin") {
    return {
      label: "PIN / Código Digital",
      cls: "bg-amber-500/15 border-amber-500/35 text-amber-300",
    };
  }
  if (s === "gift_card") {
    return {
      label: "Gift Card / Tarjeta",
      cls: "bg-pink-500/15 border-pink-500/35 text-pink-300",
    };
  }
  if (s === "evo" || s === "fragmentos" || s === "cajas") {
    return {
      label: "Regalo EVO / Cajas FF",
      cls: "bg-violet-500/15 border-violet-500/35 text-violet-300",
    };
  }
  if (s === "pass" || s === "pases" || s === "niveles") {
    return {
      label: "Pase / Membresía",
      cls: "bg-sky-500/15 border-sky-500/35 text-sky-300",
    };
  }
  if (provider === "recargas_america" || s === "recharge") {
    return {
      label: "Recarga Directa (ID / Cuenta)",
      cls: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
    };
  }
  return {
    label: section.toUpperCase() || "SERVICIO",
    cls: "bg-slate-800 border-slate-700 text-slate-300",
  };
}

export function ApiProductSummaryModal({
  product,
  onClose,
  onToggleApprove,
}: ApiProductSummaryModalProps) {
  if (!product) return null;

  const reqs = describeApiOrderRequirements(
    product.provider,
    product.section,
    product.meta
  );
  const typeBadge = getRechargeTypeBadge(product.provider, product.section);
  const catalogShortcutHref = `/admin/catalogo?api=${encodeURIComponent(
    product.provider
  )}&product=${encodeURIComponent(product.externalProductId)}`;

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Resumen Rápido del Producto"
      subtitle={`${getProviderLabel(product.provider)} · ID externo: ${product.externalProductId}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        {/* Cabecera del producto */}
        <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${typeBadge.cls}`}
            >
              {typeBadge.label}
            </span>
            {product.categoryLabel && (
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                {product.categoryLabel}
              </span>
            )}
            {product.region && (
              <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                Región: {product.region}
              </span>
            )}
            {product.inStock === false && (
              <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                Sin Stock en Proveedor
              </span>
            )}
          </div>

          <h3 className="text-base font-black text-white">{product.name}</h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <div className="rounded-lg bg-[#111827] border border-slate-800 p-2.5">
              <p className="text-[10px] text-slate-400">Costo Proveedor</p>
              <p className="text-sm font-black text-emerald-300">
                ${Number(product.price || 0).toFixed(4)} {product.currency}
              </p>
            </div>
            <div className="rounded-lg bg-[#111827] border border-slate-800 p-2.5">
              <p className="text-[10px] text-slate-400">SKU / Código</p>
              <p className="text-xs font-mono font-bold text-white truncate">
                {product.sku || product.externalProductId.slice(0, 14)}
              </p>
            </div>
            <div className="rounded-lg bg-[#111827] border border-slate-800 p-2.5">
              <p className="text-[10px] text-slate-400">Estado Catálogo</p>
              <p
                className={`text-xs font-extrabold ${
                  product.isApproved ? "text-emerald-400" : "text-amber-300"
                }`}
              >
                {product.isApproved ? "✓ Aprobado" : "Sin aprobar"}
              </p>
            </div>
          </div>
        </div>

        {/* Qué necesita pedirle al cliente */}
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sky-300 font-black uppercase tracking-wider text-[11px]">
            <ClipboardList className="h-4 w-4" /> Qué necesita pedirle al comprador
          </div>

          <div className="flex flex-wrap gap-1.5">
            {reqs.summaryBadges.map((b, i) => (
              <span
                key={i}
                className="rounded-md bg-[#0D1117] border border-sky-500/30 px-2 py-1 text-[11px] font-semibold text-sky-200"
              >
                {b}
              </span>
            ))}
          </div>

          {reqs.suggestedFields.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Campos que se crearán automáticamente en tu tienda:
              </p>
              {reqs.suggestedFields.map((f, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-[#0D1117] border border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-white">{f.label}</span>{" "}
                    <code className="text-[10px] text-sky-400">({f.field_key})</code>
                    <p className="text-[10px] text-slate-400">
                      Validación: <strong>{f.validation}</strong> · Máx. {f.max_length} car. ·{" "}
                      {f.is_required ? "Obligatorio" : "Opcional"}
                    </p>
                  </div>
                  {f.use_player_validator && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> Validador ID Activo
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-300">
              Este producto no requiere que el comprador escriba datos de cuenta (entrega de PIN o código directo).
            </p>
          )}

          {reqs.notes.length > 0 && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 space-y-1 text-[11px] text-amber-200">
              {reqs.notes.map((n, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{n}</span>
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Atajos rápidos de acción */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onToggleApprove}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              product.isApproved
                ? "bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25"
                : "bg-emerald-600 hover:bg-emerald-500 text-white"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {product.isApproved ? "Retirar aprobación" : "Aprobar para Catálogo"}
          </button>

          {product.isApproved ? (
            <Link
              href={catalogShortcutHref}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
            >
              <Sparkles className="h-4 w-4" />
              Configurar en Catálogo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="text-[11px] text-slate-400">
              Aprueba el producto primero para usar el atajo directo al Catálogo.
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}
