"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { useApp } from "@/components/providers/AppProvider";

interface PaymentLinkRow {
  id: string;
  url: string;
  amount: string | number;
  currency_code: string;
  status: "available" | "used" | "disabled";
  created_at: string;
}

export default function AdminPaymentLinksPoolPage() {
  const { currencies } = useApp();
  const [links, setLinks] = useState<PaymentLinkRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkUrls, setBulkUrls] = useState("");
  const [amount, setAmount] = useState("5.00");
  const [currencyCode, setCurrencyCode] = useState("USD");

  const loadLinks = useCallback(async () => {
    const res = await fetch("/api/admin/payment-links", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setLinks(d.links || []);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const urls = bulkUrls
      .split("\n")
      .map((u) => u.trim())
      .filter((u) => /^https:\/\//i.test(u));
    if (urls.length === 0) {
      toast.error("Ingresa al menos un enlace válido con https://");
      return;
    }

    const res = await fetch("/api/admin/payment-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        urls,
        amount: Number(amount),
        currency_code: currencyCode,
      }),
    });
    if (res.ok) {
      toast.success(`${urls.length} enlace(s) agregados al pool.`);
      setModalOpen(false);
      setBulkUrls("");
      await loadLinks();
    }
  }

  async function deleteLink(id: string) {
    await fetch(`/api/admin/payment-links?id=${id}`, { method: "DELETE" });
    await loadLinks();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">5.14 Pool Links de Pago</h1>
          <p className="text-xs text-slate-400">
            Generación y administración de enlaces de cobro rápido de un solo uso
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" /> Cargar Enlaces al Pool
        </button>
      </div>

      <div className="alv-card rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
            <tr>
              <th className="p-3.5">URL</th>
              <th className="p-3.5">Monto</th>
              <th className="p-3.5">Estado</th>
              <th className="p-3.5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {links.map((l) => (
              <tr key={l.id}>
                <td className="p-3.5 font-mono text-sky-300 max-w-md truncate">{l.url}</td>
                <td className="p-3.5 font-bold text-white">
                  {Number(l.amount).toFixed(2)} {l.currency_code}
                </td>
                <td className="p-3.5 uppercase text-[10px] font-bold text-emerald-300">
                  {l.status}
                </td>
                <td className="p-3.5 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(l.url);
                      toast.success("Enlace copiado");
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 text-sky-300"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteLink(l.id)}
                    className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Cargar Enlaces de Pago">
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-white"
            />
            <select
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-white"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={5}
            required
            value={bulkUrls}
            onChange={(e) => setBulkUrls(e.target.value)}
            placeholder="Pega uno o varios enlaces https:// (uno por línea)..."
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 font-mono text-white"
          />
          <button type="submit" className="w-full rounded-xl alv-glow-btn py-3 font-extrabold text-white">
            Guardar en el Pool
          </button>
        </form>
      </Modal>
    </div>
  );
}
