"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, Loader2, XCircle, Zap } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface TopupRow {
  id: string;
  source: "manual" | "binance_pay";
  currency_code: string;
  amount_local: string | number;
  amount_usd: string | number;
  reference: string | null;
  receipt_path: string | null;
  status: "pending" | "credited" | "rejected";
  rejection_reason: string | null;
  created_at: string;
  profiles?: { full_name: string; email: string };
  payment_methods?: { name: string } | null;
}

export default function AdminWalletTopupsPage() {
  const [filter, setFilter] = useState<"pending" | "credited" | "rejected">("pending");
  const [rows, setRows] = useState<TopupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TopupRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadRows = useCallback(async () => {
    const res = await fetch(`/api/admin/topups?status=${filter}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setRows(d.topups || []);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const ch = supabase
      .channel("admin:wallet", { config: { private: true } })
      .on("broadcast", { event: "topup_changed" }, () => {
        void loadRows();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadRows]);

  async function viewReceipt(path: string) {
    const res = await fetch(`/api/upload/signed?path=${encodeURIComponent(path)}`);
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo abrir comprobante");
      return;
    }
    setReceiptUrl(d.signedUrl);
  }

  async function reviewTopup(id: string, approve: boolean, reason?: string) {
    setProcessingId(id);
    try {
      const res = await fetch("/api/admin/topups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topupId: id, approve, reason }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo procesar la solicitud");
      toast.success(
        approve
          ? "Saldo acreditado atómicamente y notificación Push enviada."
          : "Solicitud rechazada."
      );
      setRejectTarget(null);
      setRejectReason("");
      await loadRows();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white">
          5.3 Gestión y Verificación de Saldo (Recargas de Billetera)
        </h1>
        <p className="text-xs text-slate-400">
          Monto mínimo obligatorio bloqueado a nivel motor: $1.00 USD · Las recargas por Binance Pay se acreditan automáticamente en &lt; 3s y quedan auditadas aquí
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            { k: "pending", l: "Pendientes por Verificar" },
            { k: "credited", l: "Acreditadas (Manual + Binance)" },
            { k: "rejected", l: "Rechazadas" },
          ] as const
        ).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setFilter(t.k)}
            className={cn(
              "rounded-xl px-4 py-2 text-xs font-bold border transition",
              filter === t.k
                ? "bg-[#0066FF] border-[#0066FF] text-white"
                : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
            )}
          >
            {t.l}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sky-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      ) : rows.length === 0 ? (
        <div className="alv-card rounded-2xl p-10 text-center text-xs text-slate-400">
          No hay solicitudes de recarga en este estado.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className="alv-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-white">
                    +${Number(r.amount_usd).toFixed(2)} USD
                  </span>
                  <span className="text-xs text-slate-400">
                    ({r.amount_local} {r.currency_code})
                  </span>
                  {r.source === "binance_pay" ? (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Zap className="h-3 w-3" /> Auto Bot Binance Pay
                    </span>
                  ) : (
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {r.payment_methods?.name || "Manual"}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">
                  Usuario: <strong>{r.profiles?.full_name}</strong> ({r.profiles?.email})
                </p>
                <p className="text-[11px] text-slate-400">
                  {new Date(r.created_at).toLocaleString("es")}
                  {r.reference ? ` · Ref: ${r.reference}` : ""}
                </p>
                {r.rejection_reason && (
                  <p className="text-xs text-rose-300">Motivo rechazo: {r.rejection_reason}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {r.receipt_path && (
                  <button
                    type="button"
                    onClick={() => viewReceipt(r.receipt_path!)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-sky-300"
                  >
                    <Eye className="h-3.5 w-3.5" /> Comprobante
                  </button>
                )}

                {r.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={processingId === r.id}
                      onClick={() => reviewTopup(r.id, true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirmar y Acreditar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectReason("");
                        setRejectTarget(r);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600/80 hover:bg-rose-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Rechazar
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(receiptUrl)}
        onClose={() => setReceiptUrl(null)}
        title="Comprobante Adjunto"
      >
        {receiptUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={receiptUrl}
            alt="Comprobante"
            className="w-full max-h-[70vh] object-contain rounded-xl bg-black"
          />
        )}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Rechazar Solicitud de Recarga"
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Indica al usuario el motivo del rechazo..."
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
          />
          <button
            type="button"
            disabled={!rejectReason.trim()}
            onClick={() => rejectTarget && reviewTopup(rejectTarget.id, false, rejectReason.trim())}
            className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
          >
            Confirmar Rechazo
          </button>
        </div>
      </Modal>
    </div>
  );
}
