"use client";

import React, { useEffect, useState } from "react";
import { Flame, RefreshCw } from "lucide-react";
import type { RelsRegionStock } from "@/lib/integrations/relsstore";
import { cn } from "@/lib/utils";

const STATE_BADGES: Record<
  RelsRegionStock["estado"],
  { label: string; cls: string }
> = {
  alto: {
    label: "Stock Alto",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  },
  medio: {
    label: "Stock Medio",
    cls: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  },
  pocas_unidades: {
    label: "Pocas Unidades",
    cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  },
  agotado: {
    label: "Agotado (En cola)",
    cls: "bg-orange-500/15 text-orange-300 border-orange-500/35",
  },
  pausado: {
    label: "Pausado",
    cls: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  },
  sin_dato: {
    label: "Sin dato en vivo",
    cls: "bg-slate-800 text-slate-400 border-slate-700",
  },
};

export function RelsLiveStockBanner() {
  const [data, setData] = useState<{
    configured: boolean;
    vivo: boolean;
    actualizado?: string;
    regiones: RelsRegionStock[];
  } | null>(null);

  async function loadStock(signal?: AbortSignal) {
    try {
      const res = await fetch("/api/rels/stock", { cache: "no-store", signal });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        return Boolean(json?.configured);
      }
    } catch {
      // Silenciar errores transitorios de red o aborto al desmontar
    }
    return false;
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setInterval> | null = null;

    void loadStock(controller.signal).then((isConfigured) => {
      if (isConfigured && !controller.signal.aborted) {
        timer = setInterval(() => {
          void loadStock(controller.signal);
        }, 25000);
      }
    });

    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
    };
  }, []);

  if (!data || !data.configured || data.regiones.length === 0) return null;

  return (
    <div className="alv-card rounded-2xl p-4 space-y-3 border border-sky-500/25">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-400" />
          <h3 className="text-xs font-black uppercase tracking-wider text-white">
            Stock en Vivo Free Fire · Pases, Cajas y Fragmentos
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadStock()}
          className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
        >
          <RefreshCw className="h-3 w-3" /> Actualizar
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {data.regiones.map((r) => {
          const badge = STATE_BADGES[r.estado] || STATE_BADGES.sin_dato;
          return (
            <div
              key={r.region}
              className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white">
                  {r.nombre} ({r.region})
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                    badge.cls
                  )}
                >
                  {badge.label}
                </span>
              </div>

              {r.alcanza ? (
                <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                  <div className="rounded-lg bg-[#111827] py-1.5 px-1">
                    <p className="font-black text-sky-300">{r.alcanza.pases}</p>
                    <p className="text-[10px] text-slate-400">Pases</p>
                  </div>
                  <div className="rounded-lg bg-[#111827] py-1.5 px-1">
                    <p className="font-black text-amber-300">{r.alcanza.cajas}</p>
                    <p className="text-[10px] text-slate-400">Cajas</p>
                  </div>
                  <div className="rounded-lg bg-[#111827] py-1.5 px-1">
                    <p className="font-black text-emerald-300">{r.alcanza.fragmentos}</p>
                    <p className="text-[10px] text-slate-400">Fragmentos</p>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Stock no disponible actualmente en esta región.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
