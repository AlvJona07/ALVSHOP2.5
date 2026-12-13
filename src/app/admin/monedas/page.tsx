"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Coins, Edit2, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";
import { useApp } from "@/components/providers/AppProvider";

interface CurrencyRow {
  code: string;
  name: string;
  symbol: string;
  rate_to_usd: string | number;
  decimals: number;
  is_active: boolean;
}

interface MethodRow {
  id: string;
  name: string;
  kind: "binance_pay" | "manual";
  currency_code: string;
  instructions: string | null;
  account_details: Record<string, string>;
  binance_pay_id: string | null;
  binance_email: string | null;
  qr_image_url: string | null;
  allow_topup: boolean;
  allow_checkout: boolean;
  is_active: boolean;
}

export default function AdminCurrenciesAndPaymentsPage() {
  const { refreshGlobalConfig } = useApp();
  const [currencies, setCurrencies] = useState<CurrencyRow[]>([]);
  const [methods, setMethods] = useState<MethodRow[]>([]);

  // Modal Moneda
  const [curModal, setCurModal] = useState(false);
  const [curCode, setCurCode] = useState("");
  const [curName, setCurName] = useState("");
  const [curSymbol, setCurSymbol] = useState("$");
  const [curRate, setCurRate] = useState("1");
  const [curDecimals, setCurDecimals] = useState("2");

  // Modal Método de Pago
  const [methodModal, setMethodModal] = useState(false);
  const [editMethodId, setEditMethodId] = useState<string | null>(null);
  const [mName, setMName] = useState("");
  const [mKind, setMKind] = useState<"binance_pay" | "manual">("manual");
  const [mCurrency, setMCurrency] = useState("USD");
  const [mInstructions, setMInstructions] = useState("");
  const [mDetailsText, setMDetailsText] = useState("");
  const [mPayId, setMPayId] = useState("");
  const [mPayEmail, setMPayEmail] = useState("");
  const [mQrUrl, setMQrUrl] = useState("");
  const [mActive, setMActive] = useState(true);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/finance", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCurrencies(d.currencies || []);
      setMethods(d.paymentMethods || []);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function saveCurrency(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "currency",
        code: curCode.toUpperCase().trim(),
        name: curName.trim(),
        symbol: curSymbol.trim() || "$",
        rate_to_usd: Number(curRate),
        decimals: Number(curDecimals),
        is_active: true,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Error al guardar moneda");
      return;
    }
    toast.success("Divisa actualizada.");
    setCurModal(false);
    await loadData();
    await refreshGlobalConfig();
  }

  function openMethodModal(m?: MethodRow) {
    if (m) {
      setEditMethodId(m.id);
      setMName(m.name);
      setMKind(m.kind);
      setMCurrency(m.currency_code);
      setMInstructions(m.instructions || "");
      setMDetailsText(
        Object.entries(m.account_details || {})
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n")
      );
      setMPayId(m.binance_pay_id || "");
      setMPayEmail(m.binance_email || "");
      setMQrUrl(m.qr_image_url || "");
      setMActive(m.is_active);
    } else {
      setEditMethodId(null);
      setMName("");
      setMKind("manual");
      setMCurrency(currencies[0]?.code || "USD");
      setMInstructions("");
      setMDetailsText("Banco: \nTitular: \nCuenta: ");
      setMPayId("");
      setMPayEmail("");
      setMQrUrl("");
      setMActive(true);
    }
    setMethodModal(true);
  }

  async function saveMethod(e: React.FormEvent) {
    e.preventDefault();
    const detailsObj: Record<string, string> = {};
    mDetailsText.split("\n").forEach((line) => {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && v) detailsObj[k] = v;
      }
    });

    const res = await fetch("/api/admin/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "method",
        id: editMethodId,
        name: mName.trim(),
        kind: mKind,
        currency_code: mKind === "binance_pay" ? "USDT" : mCurrency,
        instructions: mInstructions.trim() || null,
        account_details: detailsObj,
        binance_pay_id: mPayId.trim() || null,
        binance_email: mPayEmail.trim() || null,
        qr_image_url: mQrUrl || null,
        is_active: mActive,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Error al guardar método de pago");
      return;
    }
    toast.success("Método de pago guardado.");
    setMethodModal(false);
    await loadData();
    await refreshGlobalConfig();
  }

  async function deleteMethod(id: string) {
    if (!confirm("¿Eliminar este método de pago?")) return;
    const res = await fetch(`/api/admin/finance?methodId=${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Método eliminado.");
      await loadData();
      await refreshGlobalConfig();
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">5.7 Monedas y Métodos de Pago</h1>
        <p className="text-xs text-slate-400">
          Tasas de cambio respecto al USD (garantizando recarga mínima &ge; $1.00 USD) y pasarelas 100% personalizables
        </p>
      </div>

      {/* Sección Divisas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-sky-400 flex items-center gap-2">
            <Coins className="h-4 w-4" /> Divisas Soportadas
          </h2>
          <button
            type="button"
            onClick={() => {
              setCurCode("");
              setCurName("");
              setCurSymbol("$");
              setCurRate("1");
              setCurDecimals("2");
              setCurModal(true);
            }}
            className="rounded-xl bg-[#111827] border border-sky-500/40 px-3.5 py-1.5 text-xs font-bold text-sky-300"
          >
            + Agregar / Actualizar Divisa
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {currencies.map((c) => (
            <div key={c.code} className="alv-card rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-black text-white">
                  {c.code} ({c.symbol})
                </p>
                <p className="text-xs text-slate-400">{c.name}</p>
                <p className="text-xs text-sky-300 font-mono mt-1">
                  1 USD = {Number(c.rate_to_usd)} {c.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurCode(c.code);
                  setCurName(c.name);
                  setCurSymbol(c.symbol);
                  setCurRate(String(c.rate_to_usd));
                  setCurDecimals(String(c.decimals));
                  setCurModal(true);
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Sección Métodos de Pago */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
            Pasarelas y Cuentas Receptoras
          </h2>
          <button
            type="button"
            onClick={() => openMethodModal()}
            className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-4 w-4" /> Nuevo Método de Pago
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {methods.map((m) => (
            <div key={m.id} className="alv-card rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">{m.name}</h3>
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    {m.currency_code}
                  </span>
                  {m.kind === "binance_pay" && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Zap className="h-3 w-3" /> Automático
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openMethodModal(m)}
                    className="p-1.5 rounded-lg bg-slate-800 text-sky-300"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMethod(m.id)}
                    className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {m.kind === "binance_pay" ? (
                <p className="text-xs text-amber-200 font-mono">
                  Pay ID: {m.binance_pay_id || "—"} · Correo: {m.binance_email || "—"}
                </p>
              ) : (
                <p className="text-xs text-slate-400 line-clamp-2">{m.instructions}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Modal Divisa */}
      <Modal open={curModal} onClose={() => setCurModal(false)} title="Configurar Divisa">
        <form onSubmit={saveCurrency} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              maxLength={5}
              placeholder="Código (ej: COP)"
              value={curCode}
              onChange={(e) => setCurCode(e.target.value.toUpperCase())}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              placeholder="Símbolo ($)"
              value={curSymbol}
              onChange={(e) => setCurSymbol(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Nombre de la moneda"
            value={curName}
            onChange={(e) => setCurName(e.target.value)}
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400">Tasa por 1.00 USD</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={curRate}
                onChange={(e) => setCurRate(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Decimales (0-4)</label>
              <input
                type="number"
                min="0"
                max="4"
                required
                value={curDecimals}
                onChange={(e) => setCurDecimals(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl alv-glow-btn py-2.5 text-xs font-extrabold text-white">
            Guardar Divisa
          </button>
        </form>
      </Modal>

      {/* Modal Método de Pago */}
      <Modal open={methodModal} onClose={() => setMethodModal(false)} title="Configurar Método de Pago">
        <form onSubmit={saveMethod} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Nombre (ej: Pago Móvil / Zinli)"
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
            <select
              value={mKind}
              onChange={(e) => setMKind(e.target.value as "binance_pay" | "manual")}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            >
              <option value="manual">Pasarela Manual</option>
              <option value="binance_pay">Bot Automático Binance Pay</option>
            </select>
          </div>

          {mKind === "manual" ? (
            <>
              <div>
                <label className="text-xs text-slate-300">Moneda vinculada obligatoria</label>
                <select
                  value={mCurrency}
                  onChange={(e) => setMCurrency(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-300">Datos bancarios / Wallet (Clave: Valor por línea)</label>
                <textarea
                  rows={3}
                  value={mDetailsText}
                  onChange={(e) => setMDetailsText(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-2.5 text-xs font-mono text-white"
                />
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Binance Pay ID oficial"
                  value={mPayId}
                  onChange={(e) => setMPayId(e.target.value)}
                  className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-mono text-white"
                />
                <input
                  type="email"
                  placeholder="Correo receptor Binance"
                  value={mPayEmail}
                  onChange={(e) => setMPayEmail(e.target.value)}
                  className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <ImageInput
                label="Código QR de Binance Pay"
                bucket="public"
                folder="payments"
                value={mQrUrl}
                onChange={setMQrUrl}
              />
            </div>
          )}

          <textarea
            rows={2}
            placeholder="Instrucciones para el comprador..."
            value={mInstructions}
            onChange={(e) => setMInstructions(e.target.value)}
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-2.5 text-xs text-white"
          />

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={mActive} onChange={(e) => setMActive(e.target.checked)} />
            <span>Método activo en tienda y recargas</span>
          </label>

          <button type="submit" className="w-full rounded-xl alv-glow-btn py-2.5 text-xs font-extrabold text-white">
            Guardar Método de Pago
          </button>
        </form>
      </Modal>
    </div>
  );
}
