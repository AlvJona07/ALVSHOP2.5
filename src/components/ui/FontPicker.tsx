"use client";

import React, { useEffect, useState } from "react";
import { Check, Type } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { STORE_FONTS, buildGoogleFontsHref, getFontCss } from "@/lib/fonts";
import { cn } from "@/lib/utils";

let allFontsLoaded = false;

function ensureAllPreviewFontsLoaded() {
  if (typeof document === "undefined" || allFontsLoaded) return;
  const existing = document.getElementById("alv-all-preview-fonts");
  if (existing) {
    allFontsLoaded = true;
    return;
  }
  const link = document.createElement("link");
  link.id = "alv-all-preview-fonts";
  link.rel = "stylesheet";
  link.href = buildGoogleFontsHref();
  document.head.appendChild(link);
  allFontsLoaded = true;
}

interface FontPickerProps {
  label: string;
  value: string;
  onChange: (fontName: string) => void;
  previewText?: string;
  allowInherit?: boolean;
  inheritLabel?: string;
}

export function FontPicker({
  label,
  value,
  onChange,
  previewText = "ALV SHOP · Free Fire 100+10 · Comprar $1.00",
  allowInherit = false,
  inheritLabel = "Usar tipografía global del catálogo",
}: FontPickerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) ensureAllPreviewFontsLoaded();
  }, [open]);

  const selectedMeta = STORE_FONTS.find((f) => f.name === value);

  return (
    <div>
      <label className="text-xs font-semibold text-slate-300 block">{label}</label>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 hover:border-sky-500/50 px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition"
      >
        <div className="min-w-0">
          <p
            className="text-sm font-bold text-white truncate"
            style={{ fontFamily: getFontCss(value) }}
          >
            {selectedMeta ? selectedMeta.label : inheritLabel}
          </p>
          <p className="text-[10px] text-slate-400 truncate">
            {selectedMeta ? selectedMeta.styleTag : "Clic para elegir tipografía con vista previa"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-500/30 px-2.5 py-1 text-[11px] font-bold text-sky-300 shrink-0">
          <Type className="h-3.5 w-3.5" /> Cambiar
        </span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Elegir Tipografía · ${label}`}
        subtitle="Toca una fuente para aplicarla. Cada tarjeta muestra un ejemplo real de cómo se verá."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
          {allowInherit && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={cn(
                "w-full text-left rounded-xl border p-3.5 flex items-center justify-between gap-3 transition",
                !value
                  ? "bg-[#0066FF]/15 border-[#0066FF] text-white"
                  : "bg-[#0D1117] border-slate-800 hover:border-sky-500/40 text-slate-200"
              )}
            >
              <div>
                <p className="text-xs font-black text-white">{inheritLabel}</p>
                <p className="text-[11px] text-slate-400">
                  Hereda automáticamente la fuente configurada en 5.8 Branding
                </p>
              </div>
              {!value && <Check className="h-4 w-4 text-sky-400 shrink-0" />}
            </button>
          )}

          {STORE_FONTS.map((font) => {
            const active = value === font.name;
            return (
              <button
                key={font.name}
                type="button"
                onClick={() => {
                  onChange(font.name);
                  setOpen(false);
                }}
                className={cn(
                  "w-full text-left rounded-xl border p-4 transition space-y-1.5",
                  active
                    ? "bg-[#0066FF]/15 border-[#0066FF]"
                    : "bg-[#0D1117] border-slate-800 hover:border-sky-500/40"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-sky-300">{font.label}</span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {font.styleTag}
                    </span>
                  </div>
                  {active && <Check className="h-4 w-4 text-sky-400 shrink-0" />}
                </div>
                <p
                  className="text-base sm:text-lg font-bold text-white leading-snug"
                  style={{ fontFamily: font.cssFamily }}
                >
                  {previewText}
                </p>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
