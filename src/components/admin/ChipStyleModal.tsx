"use client";

import React from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface ChipStyleConfig {
  label?: string;
  icon?: string;
  bg?: string;
  text?: string;
  border?: string;
}

const QUICK_ICONS = ["💎", "💳", "🎁", "🔥", "🎮", "👑", "⚡", "🎬", "⭐", "❤️", "🛡️", "🎟️"];

const PRESETS: { name: string; bg: string; text: string; border: string }[] = [
  { name: "Azul Eléctrico", bg: "#0066FF", text: "#FFFFFF", border: "#38BDF8" },
  { name: "Rosa Likes", bg: "#111827", text: "#FDA4AF", border: "#F43F5E" },
  { name: "Dorado VIP", bg: "#1C1917", text: "#FCD34D", border: "#F59E0B" },
  { name: "Esmeralda", bg: "#052E16", text: "#6EE7B7", border: "#10B981" },
  { name: "Morado Gaming", bg: "#1E1B4B", text: "#C4B5FD", border: "#8B5CF6" },
  { name: "Oscuro Sutil", bg: "#111827", text: "#E2E8F0", border: "#334155" },
];

interface ChipStyleModalProps {
  open: boolean;
  onClose: () => void;
  itemName: string;
  value: ChipStyleConfig;
  onChange: (next: ChipStyleConfig) => void;
}

export function ChipStyleModal({
  open,
  onClose,
  itemName,
  value,
  onChange,
}: ChipStyleModalProps) {
  const previewLabel = value.label?.trim() || itemName || "Etiqueta";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Personalizar Etiqueta / Cápsula"
      subtitle="Configura el icono, texto y colores de esta etiqueta para Categorías, Subcategorías y Productos."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Vista previa en vivo */}
        <div className="rounded-2xl bg-[#090B10] border border-slate-800 p-5 flex flex-col items-center justify-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Vista Previa en Vivo
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold border transition"
            style={{
              backgroundColor: value.bg || "#111827",
              color: value.text || "#E2E8F0",
              borderColor: value.border || "#1E293B",
            }}
          >
            {value.icon && <span>{value.icon}</span>}
            <span>{previewLabel}</span>
          </span>
        </div>

        {/* Texto e icono */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-300">
              Texto de la etiqueta (opcional)
            </label>
            <input
              type="text"
              maxLength={40}
              value={value.label || ""}
              onChange={(e) => onChange({ ...value, label: e.target.value })}
              placeholder={itemName || "Usa el nombre del ítem"}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Icono / Emoji</label>
            <input
              type="text"
              maxLength={4}
              value={value.icon || ""}
              onChange={(e) => onChange({ ...value, icon: e.target.value })}
              placeholder="Ej: 💎"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-center text-white"
            />
          </div>
        </div>

        {/* Selector rápido de emojis */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_ICONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onChange({ ...value, icon: emoji })}
              className="h-8 w-8 rounded-lg bg-[#0D1117] border border-slate-800 hover:border-sky-500/50 text-sm flex items-center justify-center"
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Presets rápidos de color */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400">Estilos rápidos</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() =>
                  onChange({ ...value, bg: p.bg, text: p.text, border: p.border })
                }
                className="rounded-full px-3 py-1 text-[11px] font-bold border transition"
                style={{ backgroundColor: p.bg, color: p.text, borderColor: p.border }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Colores manuales */}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block">Fondo</label>
            <input
              type="color"
              value={value.bg || "#111827"}
              onChange={(e) => onChange({ ...value, bg: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg bg-[#0D1117] border border-slate-800 cursor-pointer"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block">Texto</label>
            <input
              type="color"
              value={value.text || "#E2E8F0"}
              onChange={(e) => onChange({ ...value, text: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg bg-[#0D1117] border border-slate-800 cursor-pointer"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block">Borde</label>
            <input
              type="color"
              value={value.border || "#1E293B"}
              onChange={(e) => onChange({ ...value, border: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg bg-[#0D1117] border border-slate-800 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => onChange({})}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restablecer
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-5 py-2 text-xs font-extrabold text-white"
          >
            <Sparkles className="h-3.5 w-3.5" /> Aplicar Estilo
          </button>
        </div>
      </div>
    </Modal>
  );
}
