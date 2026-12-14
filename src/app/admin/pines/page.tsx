"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Info,
  KeyRound,
  Loader2,
  Power,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";

interface InternalPinRow {
  id: string;
  order_id: string | null;
  order_code: string | null;
  provider: string;
  external_product_id: string | null;
  player_id: string;
  provider_order_ref: string | null;
  redemption_status: "pending" | "redeeming" | "redeemed" | "failed" | "manual_required";
  redeemed_note: string | null;
  last_error: string | null;
  attempts: number;
  redeemed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface LiveLogRow {
  id: string;
  source: "pin_bot" | "supplier_dispatch" | "binance_bot";
  level: "info" | "success" | "warning" | "error";
  order_id: string | null;
  order_code: string | null;
  pin_id: string | null;
  player_id: string | null;
  title: string;
  message: string;
  raw_detail: string | null;
  created_at: string;
}

const PIN_STATUS_UI: Record<
  InternalPinRow["redemption_status"],
  { label: string; cls: string }
> = {
  pending: {
    label: "Pendiente",
    cls: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  },
  redeeming: {
    label: "Canjeando...",
    cls: "bg-indigo-500/15 text-indigo-300 border-indigo-500/40",
  },
  redeemed: {
    label: "Canjeado",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  },
  failed: {
    label: "Fallido",
    cls: "bg-rose-500/15 text-rose-300 border-rose-500/40",
  },
  manual_required: {
    label: "Revisión Manual",
    cls: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  },
};

export default function AdminPinesBotPage() {
  const [pins, setPins] = useState<InternalPinRow[]>([]);
  const [logs, setLogs] = useState<LiveLogRow[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    redeeming: 0,
    redeemed: 0,
    failed: 0,
  });
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [togglingBot, setTogglingBot] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [logSourceFilter, setLogSourceFilter] = useState<string>("all");
  const [livePaused, setLivePaused] = useState(false);

  // Modal editar estado / ID
  const [editingPin, setEditingPin] = useState<InternalPinRow | null>(null);
  const [editStatus, setEditStatus] = useState<InternalPinRow["redemption_status"]>("redeemed");
  const [editPlayerId, setEditPlayerId] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editCompleteOrder, setEditCompleteOrder] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal revelar PIN
  const [revealed, setRevealed] = useState<{
    orderCode: string | null;
    playerId: string;
    pin: string;
  } | null>(null);
  const [revealingId, setRevealingId] = useState<string | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (statusFilter) params.set("status", statusFilter);
        if (logSourceFilter !== "all") params.set("source", logSourceFilter);
        const res = await fetch(`/api/admin/pins?${params}`, { cache: "no-store" });
        if (!res.ok) return;
        const d = await res.json();
        setPins(d.pins || []);
        setLogs(d.logs || []);
        if (d.stats) setStats(d.stats);
        if (d.settings) setAutoEnabled(Boolean(d.settings.auto_redeem_enabled));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter, logSourceFilter]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Logs en vivo cada 4 segundos cuando la pestaña está visible
  useEffect(() => {
    if (livePaused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadData(true);
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [livePaused, loadData]);

  async function toggleBotSwitch() {
    setTogglingBot(true);
    try {
      const next = !autoEnabled;
      const res = await fetch("/api/admin/pins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_bot", auto_redeem_enabled: next }),
      });
      if (!res.ok) throw new Error("No se pudo cambiar el estado del bot");
      setAutoEnabled(next);
      toast.success(next ? "Bot Canjeador ACTIVADO." : "Bot Canjeador PAUSADO.");
      void loadData(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setTogglingBot(false);
    }
  }

  function openEditModal(pin: InternalPinRow) {
    setEditingPin(pin);
    setEditStatus(pin.redemption_status === "redeemed" ? "redeemed" : "redeemed");
    setEditPlayerId(pin.player_id);
    setEditNote(pin.redeemed_note || "");
    setEditCompleteOrder(true);
  }

  async function savePinEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPin) return;
    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/pins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_pin",
          pinId: editingPin.id,
          status: editStatus,
          playerId: editPlayerId.trim(),
          note: editNote.trim(),
          completeOrder: editStatus === "redeemed" && editCompleteOrder,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo actualizar");
      toast.success("Estado del PIN actualizado correctamente.");
      setEditingPin(null);
      await loadData(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSavingEdit(false);
    }
  }

  async function quickRetry(pin: InternalPinRow) {
    const res = await fetch("/api/admin/pins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_pin",
        pinId: pin.id,
        status: "pending",
        note: "Reintento manual solicitado desde el panel admin.",
      }),
    });
    if (res.ok) {
      toast.success(`PIN ${pin.order_code || ""} puesto en cola para reintentar.`);
      void loadData(true);
    } else {
      toast.error("No se pudo poner en cola.");
    }
  }

  async function revealPin(pinId: string) {
    setRevealingId(pinId);
    try {
      const res = await fetch("/api/admin/pins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reveal_pin", pinId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo consultar el PIN");
      setRevealed({ orderCode: d.orderCode, playerId: d.playerId, pin: d.pin });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al descifrar");
    } finally {
      setRevealingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <KeyRound className="h-6 w-6 text-sky-400" />
            5.16 Bóveda, Bot de Pines y Logs en Vivo
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Control de PINes ocultos al cliente (redeempins.com), edición manual de estados y monitor en tiempo real traducido a español claro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingBot}
            onClick={toggleBotSwitch}
            className={cn(
              "rounded-xl px-4 py-2.5 text-xs font-extrabold flex items-center gap-2 border transition disabled:opacity-50",
              autoEnabled
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25"
            )}
          >
            <Power className="h-4 w-4" />
            {autoEnabled ? "Bot Canjeador: ACTIVO" : "Bot Canjeador: PAUSADO"}
          </button>

          <button
            type="button"
            onClick={() => void loadData(false)}
            className="rounded-xl bg-[#111827] border border-slate-800 hover:border-sky-500/40 px-3.5 py-2.5 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Actualizar
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Pendientes de Canje</p>
          <p className="text-2xl font-black text-sky-300 mt-1">{stats.pending}</p>
          <p className="text-[10px] text-slate-500">{stats.redeeming} en curso ahora</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">PINes Canjeados</p>
          <p className="text-2xl font-black text-emerald-400 mt-1">{stats.redeemed}</p>
          <p className="text-[10px] text-slate-500">Completados en cuenta</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Fallidos / Revisión</p>
          <p className="text-2xl font-black text-amber-300 mt-1">{stats.failed}</p>
          <p className="text-[10px] text-slate-500">Editables manualmente</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Total en Bóveda</p>
          <p className="text-2xl font-black text-white mt-1">{stats.total}</p>
          <p className="text-[10px] text-slate-500">Cifrados AES-256-GCM</p>
        </div>
      </div>

      {/* SECCIÓN 1: LOGS EN VIVO TRADUCIDOS */}
      <section className="alv-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {!livePaused && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={cn(
                  "relative inline-flex rounded-full h-2.5 w-2.5",
                  livePaused ? "bg-slate-500" : "bg-emerald-500"
                )}
              />
            </span>
            <Activity className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-black text-white">
              Logs en Vivo (Traducidos para Administración)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", "Todos"],
                ["pin_bot", "Bot de Pines"],
                ["supplier_dispatch", "Despacho APIs"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setLogSourceFilter(val)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-bold border transition",
                  logSourceFilter === val
                    ? "bg-[#0066FF] border-[#0066FF] text-white"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                )}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setLivePaused((p) => !p)}
              className="rounded-lg bg-[#0D1117] border border-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
            >
              {livePaused ? "Reanudar vivo" : "Pausar vivo"}
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-6 text-center text-xs text-slate-400">
            Aún no hay eventos registrados. En cuanto se confirme un pedido con API o PIN, verás aquí cada paso traducido al español.
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {logs.map((log) => {
              const Icon =
                log.level === "success"
                  ? CheckCircle2
                  : log.level === "error"
                  ? XCircle
                  : log.level === "warning"
                  ? AlertTriangle
                  : Info;
              const style =
                log.level === "success"
                  ? "border-emerald-500/30 bg-emerald-950/20 text-emerald-300"
                  : log.level === "error"
                  ? "border-rose-500/35 bg-rose-950/25 text-rose-300"
                  : log.level === "warning"
                  ? "border-amber-500/35 bg-amber-950/20 text-amber-300"
                  : "border-slate-800 bg-[#0D1117] text-sky-300";

              return (
                <div key={log.id} className={cn("rounded-xl border p-3 space-y-1", style)}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-black text-white">{log.title}</span>
                      {log.order_code && (
                        <span className="rounded bg-slate-900/80 border border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-sky-300">
                          {log.order_code}
                        </span>
                      )}
                      {log.player_id && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          ID: {log.player_id}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("es")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{log.message}</p>
                  {log.raw_detail && (
                    <details className="text-[10px] text-slate-400 pt-0.5">
                      <summary className="cursor-pointer hover:text-slate-200">
                        Ver detalle técnico
                      </summary>
                      <code className="block mt-1 rounded bg-black/40 p-2 font-mono break-all text-slate-300">
                        {log.raw_detail}
                      </code>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECCIÓN 2: BÓVEDA DE PINES INTERNOS */}
      <section className="alv-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Bot className="h-4 w-4 text-sky-400" /> Bóveda de Pines por Pedido ({pins.length})
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["", "Todos"],
                ["pending", "Pendientes"],
                ["redeemed", "Canjeados"],
                ["failed", "Fallidos"],
                ["manual_required", "Manual"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-bold border transition",
                  statusFilter === val
                    ? "bg-[#0066FF] border-[#0066FF] text-white"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando bóveda...
          </div>
        ) : pins.length === 0 ? (
          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-8 text-center text-xs text-slate-400">
            No hay PINes en esta categoría todavía.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Orden</th>
                  <th className="py-2.5 pr-3">ID Jugador</th>
                  <th className="py-2.5 pr-3">Estado</th>
                  <th className="py-2.5 pr-3">Intentos</th>
                  <th className="py-2.5 pr-3">Diagnóstico / Nota</th>
                  <th className="py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {pins.map((p) => {
                  const badge = PIN_STATUS_UI[p.redemption_status] || PIN_STATUS_UI.pending;
                  return (
                    <tr key={p.id} className="hover:bg-[#161E31]/40">
                      <td className="py-3 pr-3 font-mono font-bold text-white whitespace-nowrap">
                        {p.order_code || p.order_id?.slice(0, 8)}
                      </td>
                      <td className="py-3 pr-3 font-mono text-sky-300 whitespace-nowrap">
                        {p.player_id}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold",
                            badge.cls
                          )}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-slate-300">{p.attempts}</td>
                      <td className="py-3 pr-3 text-slate-300 max-w-xs truncate">
                        {p.last_error || p.redeemed_note || "En espera de canje"}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={revealingId === p.id}
                            onClick={() => void revealPin(p.id)}
                            className="rounded-lg bg-[#0D1117] border border-slate-700 hover:border-sky-500/50 px-2.5 py-1 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1"
                          >
                            <Eye className="h-3.5 w-3.5" /> Ver PIN
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="rounded-lg bg-sky-500/15 border border-sky-500/40 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300 inline-flex items-center gap-1"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Editar
                          </button>
                          {(p.redemption_status === "failed" ||
                            p.redemption_status === "manual_required") && (
                            <button
                              type="button"
                              onClick={() => void quickRetry(p)}
                              className="rounded-lg bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-bold text-amber-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Reintentar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Editar Estado / ID del PIN */}
      <Modal
        open={Boolean(editingPin)}
        onClose={() => setEditingPin(null)}
        title={`Editar PIN · ${editingPin?.order_code || ""}`}
        subtitle="Puedes cambiar el estado a Canjeado o corregir el ID de jugador si hubo algún fallo"
      >
        {editingPin && (
          <form onSubmit={savePinEdit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-300">Estado del PIN</label>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as InternalPinRow["redemption_status"])
                }
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="redeemed">Canjeado (Exitoso)</option>
                <option value="pending">Pendiente (Reintentar con Bot)</option>
                <option value="failed">Fallido</option>
                <option value="manual_required">Revisión Manual</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">ID de Jugador</label>
              <input
                type="text"
                value={editPlayerId}
                onChange={(e) => setEditPlayerId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">Nota / Motivo</label>
              <textarea
                rows={2}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Ej: Canjeado manualmente en redeempins.com"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
              />
            </div>

            {editStatus === "redeemed" && (
              <label className="flex items-center gap-2 text-xs font-bold text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editCompleteOrder}
                  onChange={(e) => setEditCompleteOrder(e.target.checked)}
                  className="h-4 w-4 accent-[#0066FF]"
                />
                Completar también el pedido del cliente y enviarle Notificación Push
              </label>
            )}

            <button
              type="submit"
              disabled={savingEdit}
              className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {savingEdit ? "Guardando..." : "Guardar Estado del PIN"}
            </button>
          </form>
        )}
      </Modal>

      {/* Modal: Revelar PIN (Uso exclusivo Admin) */}
      <Modal
        open={Boolean(revealed)}
        onClose={() => setRevealed(null)}
        title={`PIN Interno · ${revealed?.orderCode || ""}`}
        subtitle="Acceso auditado · Nunca compartas este código con el cliente"
      >
        {revealed && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#0D1117] border border-sky-500/30 p-4 space-y-2">
              <p className="text-[11px] text-slate-400">
                ID de Jugador: <strong className="text-white font-mono">{revealed.playerId}</strong>
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-black/50 p-3 border border-slate-800">
                <code className="text-sm font-mono font-black text-sky-300 break-all">
                  {revealed.pin}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(revealed.pin);
                    toast.success("PIN copiado al portapapeles.");
                  }}
                  className="rounded-lg bg-slate-800 hover:bg-slate-700 p-2 text-slate-200 shrink-0"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>

            <a
              href="https://redeempins.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white flex items-center justify-center gap-2"
            >
              Abrir redeempins.com para canje manual <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        )}
      </Modal>
    </div>
  );
}
