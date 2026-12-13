"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Loader2,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface AdminOrderRow {
  id: string;
  order_code?: string;
  user_id: string;
  quantity: number;
  currency_code: string;
  subtotal_amount: string | number;
  discount_amount: string | number;
  net_paid_amount: string | number;
  net_paid_local: string | number;
  refunded_amount: string | number;
  payment_kind: string;
  payment_reference: string | null;
  receipt_path: string | null;
  custom_field_values: Record<string, string>;
  item_snapshot: { name?: string; path?: string[]; stock_linked?: boolean };
  status: OrderStatus;
  delivery_message: string | null;
  rejection_reason: string | null;
  admin_notes: string | null;
  created_at: string;
  profiles?: { full_name: string; email: string; whatsapp_country_code: string; whatsapp_number: string };
}

export default function AdminOrdersPage() {
  const [phase, setPhase] = useState<OrderStatus>("new");
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [actionOrder, setActionOrder] = useState<{
    order: AdminOrderRow;
    mode: "complete" | "reject" | "refund";
  } | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [refundInput, setRefundInput] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const res = await fetch(`/api/admin/orders?status=${phase}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setOrders(d.orders || []);
    }
    setLoading(false);
  }, [phase]);

  useEffect(() => {
    setLoading(true);
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const ch = supabase
      .channel("admin:orders", { config: { private: true } })
      .on("broadcast", { event: "order_changed" }, () => {
        void loadOrders();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadOrders]);

  async function openPrivateReceipt(path: string) {
    const res = await fetch(`/api/upload/signed?path=${encodeURIComponent(path)}`);
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo abrir el comprobante");
      return;
    }
    setReceiptUrl(d.signedUrl);
  }

  async function updateStatus(orderId: string, nextStatus: OrderStatus, extra?: Record<string, string>) {
    setProcessingId(orderId);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status: nextStatus, ...(extra || {}) }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo actualizar el pedido");
      toast.success(`Pedido actualizado a ${ORDER_STATUS_META[nextStatus].label}`);
      setActionOrder(null);
      setNoteInput("");
      await loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setProcessingId(null);
    }
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!actionOrder) return;
    setProcessingId(actionOrder.order.id);
    try {
      const res = await fetch("/api/admin/orders/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: actionOrder.order.id,
          amount: refundInput,
          reason: noteInput.trim() || "Reembolso administrativo",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al reembolsar");
      toast.success("Reembolso acreditado sobre monto neto pagado.");
      setActionOrder(null);
      setNoteInput("");
      setRefundInput("");
      await loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white">5.2 Gestor de Pedidos</h1>
        <p className="text-xs text-slate-400">
          Flujo en tiempo real de 4 fases con despacho automático de Stock Streaming y notificaciones Push
        </p>
      </div>

      {/* 4 Fases */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(["new", "processing", "completed", "rejected"] as OrderStatus[]).map((st) => {
          const meta = ORDER_STATUS_META[st];
          const active = phase === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setPhase(st)}
              className={cn(
                "rounded-xl border p-3 text-left transition",
                active
                  ? "bg-[#0066FF]/20 border-[#0066FF] text-white"
                  : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
              )}
            >
              <p className="text-xs font-extrabold">{meta.label}</p>
              <p className="text-[10px] opacity-75 truncate">{meta.description}</p>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sky-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      ) : orders.length === 0 ? (
        <div className="alv-card rounded-2xl p-10 text-center text-xs text-slate-400">
          No hay pedidos en la fase <strong>{ORDER_STATUS_META[phase].label}</strong>.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const maxRefundable = (
              Number(o.net_paid_amount) - Number(o.refunded_amount)
            ).toFixed(2);

            return (
              <div key={o.id} className="alv-card rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-white">
                        {o.item_snapshot?.name || "Producto"} × {o.quantity}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                        {o.order_code || `#${o.id.slice(0, 8)}`}
                      </span>
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                        {o.payment_kind}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Cliente: <strong>{o.profiles?.full_name || "—"}</strong> ({o.profiles?.email}) ·{" "}
                      {o.profiles?.whatsapp_country_code} {o.profiles?.whatsapp_number}
                    </p>
                    <p className="text-xs text-slate-400">
                      Subtotal: ${Number(o.subtotal_amount).toFixed(2)} · Descuento: -$
                      {Number(o.discount_amount).toFixed(2)} ·{" "}
                      <strong className="text-emerald-300">
                        Neto Pagado: ${Number(o.net_paid_amount).toFixed(2)} USD
                      </strong>{" "}
                      ({o.net_paid_local} {o.currency_code})
                      {Number(o.refunded_amount) > 0 && (
                        <span className="text-amber-300 ml-2">
                          (Reembolsado: ${Number(o.refunded_amount).toFixed(2)})
                        </span>
                      )}
                    </p>
                    {o.payment_reference && (
                      <p className="text-xs font-mono text-amber-300">
                        Referencia: {o.payment_reference}
                      </p>
                    )}
                    {Object.keys(o.custom_field_values || {}).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {Object.entries(o.custom_field_values).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded-lg bg-[#0D1117] border border-sky-500/30 px-2.5 py-1 text-xs text-white"
                          >
                            <span className="text-slate-400">{k}:</span> <strong>{v}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                    {o.admin_notes && (
                      <p className="text-xs text-amber-300">{o.admin_notes}</p>
                    )}
                  </div>

                  {/* Acciones según fase */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {o.receipt_path && (
                      <button
                        type="button"
                        onClick={() => openPrivateReceipt(o.receipt_path!)}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" /> Comprobante
                      </button>
                    )}

                    {o.status === "new" && (
                      <>
                        <button
                          type="button"
                          disabled={processingId === o.id}
                          onClick={() => updateStatus(o.id, "processing")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirmar Pago
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteInput("");
                            setActionOrder({ order: o, mode: "reject" });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-600/80 hover:bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Rechazar
                        </button>
                      </>
                    )}

                    {o.status === "processing" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteInput(o.delivery_message || "");
                            setActionOrder({ order: o, mode: "complete" });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          <Send className="h-3.5 w-3.5" /> Marcar Finalizado
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteInput("");
                            setActionOrder({ order: o, mode: "reject" });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-950/50"
                        >
                          Rechazar y Reembolsar
                        </button>
                      </>
                    )}

                    {(o.status === "processing" || o.status === "completed") &&
                      Number(maxRefundable) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundInput(maxRefundable);
                            setNoteInput("");
                            setActionOrder({ order: o, mode: "refund" });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/10"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reembolsar
                        </button>
                      )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visor de Comprobante Privado */}
      <Modal
        open={Boolean(receiptUrl)}
        onClose={() => setReceiptUrl(null)}
        title="Comprobante de Pago (URL Firmada Temporal)"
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

      {/* Modal Completar / Rechazar / Reembolsar */}
      <Modal
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        title={
          actionOrder?.mode === "complete"
            ? "Entregar y Finalizar Pedido"
            : actionOrder?.mode === "reject"
            ? "Rechazar Pedido"
            : "Reembolsar sobre Monto Neto Pagado"
        }
      >
        {actionOrder?.mode === "refund" ? (
          <form onSubmit={submitRefund} className="space-y-4">
            <p className="text-xs text-slate-300">
              Techo máximo reembolsable (Neto pagado menos reembolsos previos):{" "}
              <strong className="text-emerald-400">
                $
                {(
                  Number(actionOrder.order.net_paid_amount) -
                  Number(actionOrder.order.refunded_amount)
                ).toFixed(2)}{" "}
                USD
              </strong>
            </p>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={(
                Number(actionOrder.order.net_paid_amount) -
                Number(actionOrder.order.refunded_amount)
              ).toFixed(2)}
              required
              value={refundInput}
              onChange={(e) => setRefundInput(e.target.value)}
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white"
            />
            <textarea
              rows={2}
              required
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Motivo del reembolso..."
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
            />
            <button
              type="submit"
              className="w-full rounded-xl alv-glow-btn py-2.5 text-xs font-extrabold text-white"
            >
              Acreditar Reembolso a Billetera
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <textarea
              rows={3}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                actionOrder?.mode === "complete"
                  ? "Nota de entrega o PIN para el cliente (opcional)..."
                  : "Indica el motivo del rechazo al cliente..."
              }
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!actionOrder) return;
                if (actionOrder.mode === "complete") {
                  void updateStatus(actionOrder.order.id, "completed", {
                    deliveryMessage: noteInput,
                  });
                } else {
                  void updateStatus(actionOrder.order.id, "rejected", {
                    reason: noteInput || "Pago no verificado",
                  });
                }
              }}
              className="w-full rounded-xl alv-glow-btn py-2.5 text-xs font-extrabold text-white"
            >
              Confirmar Acción
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
