"use client";

import React, { useMemo, useState } from "react";
import { Wallet, Zap, Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";
import { BinanceVerifierPanel } from "@/components/store/BinanceVerifierPanel";
import { useApp } from "@/components/providers/AppProvider";
import { localToUsdCredit, minTopupLocal } from "@/lib/constants";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function WalletTopupModal() {
  const {
    topupModalOpen,
    closeTopupModal,
    profile,
    paymentMethods,
    currencies,
    refreshUserState,
  } = useApp();

  const binanceMethod = useMemo(
    () => paymentMethods.find((m) => m.kind === "binance_pay" && m.allow_topup),
    [paymentMethods]
  );
  const manualMethods = useMemo(
    () => paymentMethods.filter((m) => m.kind === "manual" && m.allow_topup),
    [paymentMethods]
  );

  const [tab, setTab] = useState<"binance" | "manual">("binance");
  const [usdtAmount, setUsdtAmount] = useState("5.00");
  const [selectedMethodId, setSelectedMethodId] = useState<string>("");
  const [localAmount, setLocalAmount] = useState("");
  const [reference, setReference] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeManualMethod = useMemo(
    () => manualMethods.find((m) => m.id === selectedMethodId) || manualMethods[0] || null,
    [manualMethods, selectedMethodId]
  );

  const manualCurrency = useMemo(
    () =>
      currencies.find((c) => c.code === activeManualMethod?.currency_code) || {
        code: "USD",
        name: "USD",
        symbol: "$",
        rate_to_usd: 1,
        decimals: 2,
      },
    [currencies, activeManualMethod]
  );

  const minLocal = useMemo(() => minTopupLocal(manualCurrency), [manualCurrency]);
  const estimatedUsd = useMemo(
    () => localToUsdCredit(localAmount || "0", manualCurrency.rate_to_usd),
    [localAmount, manualCurrency.rate_to_usd]
  );

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeManualMethod) {
      toast.error("Selecciona un método de pago.");
      return;
    }
    if (Number(estimatedUsd) < 1) {
      toast.error(`El monto mínimo de recarga es $1.00 USD (${manualCurrency.symbol}${minLocal} ${manualCurrency.code}).`);
      return;
    }
    if (!reference.trim() && !receiptPath) {
      toast.error("Ingresa el número de referencia o sube el comprobante de pago.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethodId: activeManualMethod.id,
          amountLocal: localAmount,
          reference: reference.trim(),
          receiptPath: receiptPath || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo registrar la recarga");

      toast.success("Solicitud de recarga enviada. Administración verificará tu comprobante.");
      setLocalAmount("");
      setReference("");
      setReceiptPath("");
      await refreshUserState();
      closeTopupModal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al enviar solicitud");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={topupModalOpen}
      onClose={closeTopupModal}
      title="Recargar Saldo de Billetera"
      subtitle="Monto mínimo obligatorio: $1.00 USD (o equivalente exacto en tu moneda local)"
      maxWidthClass="max-w-xl"
    >
      {!profile || profile.is_guest ? (
        <div className="py-6 text-center space-y-4">
          <Wallet className="h-10 w-10 text-sky-400 mx-auto" />
          <p className="text-sm text-slate-300">
            Inicia sesión en tu cuenta de ALV SHOP para recargar y usar tu billetera.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/login"
              onClick={closeTopupModal}
              className="rounded-xl alv-glow-btn px-5 py-2.5 text-sm font-bold text-white"
            >
              Iniciar Sesión
            </Link>
            <Link
              href="/registro"
              onClick={closeTopupModal}
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              Crear Cuenta
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0D1117] p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setTab("binance")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition",
                tab === "binance"
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <Zap className="h-4 w-4" /> Binance Pay (Instantáneo)
            </button>
            <button
              type="button"
              onClick={() => setTab("manual")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition",
                tab === "manual"
                  ? "bg-[#0066FF] text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <Building2 className="h-4 w-4" /> Métodos Manuales
            </button>
          </div>

          {tab === "binance" ? (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Monto a recargar en USDT (Mínimo 1.00 USDT)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="number"
                    min="1.00"
                    step="0.01"
                    value={usdtAmount}
                    onChange={(e) => setUsdtAmount(e.target.value)}
                    className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2 text-sm font-bold text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  {["1.00", "5.00", "10.00", "25.00"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setUsdtAmount(preset)}
                      className={cn(
                        "rounded-xl px-3 py-2 text-xs font-bold border transition",
                        usdtAmount === preset
                          ? "bg-sky-500/20 border-sky-400 text-sky-300"
                          : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                      )}
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
                {Number(usdtAmount) < 1 && (
                  <p className="text-xs text-rose-400 mt-1">
                    El monto mínimo permitido es $1.00 USDT.
                  </p>
                )}
              </div>

              {Number(usdtAmount) >= 1 && (
                <BinanceVerifierPanel
                  purpose="topup"
                  expectedUsdt={Number(usdtAmount).toFixed(2)}
                  binanceMethod={binanceMethod}
                  onVerified={async () => {
                    await refreshUserState();
                    closeTopupModal();
                  }}
                />
              )}
            </div>
          ) : manualMethods.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No hay métodos de pago manuales activos actualmente. Usa Binance Pay para acreditación instantánea.
            </p>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Selecciona pasarela / banco
                </label>
                <select
                  value={activeManualMethod?.id || ""}
                  onChange={(e) => setSelectedMethodId(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                >
                  {manualMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.currency_code})
                    </option>
                  ))}
                </select>
              </div>

              {activeManualMethod && (
                <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 space-y-2 text-xs">
                  {activeManualMethod.instructions && (
                    <p className="text-slate-300">{activeManualMethod.instructions}</p>
                  )}
                  {Object.entries(activeManualMethod.account_details || {}).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {Object.entries(activeManualMethod.account_details).map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-[#111827] px-2.5 py-1.5">
                          <span className="text-slate-400">{k}: </span>
                          <strong className="text-white">{String(v)}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Monto enviado ({manualCurrency.code}) · Mín: {manualCurrency.symbol}
                    {minLocal}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={minLocal}
                    required
                    value={localAmount}
                    onChange={(e) => setLocalAmount(e.target.value)}
                    placeholder={minLocal}
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  <p className="text-[11px] text-sky-400 mt-1">
                    Equivalente a acreditar: <strong>${Number(estimatedUsd).toFixed(2)} USD</strong>
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Referencia / Nº de operación
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Ej: 00491827"
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                  />
                </div>
              </div>

              <ImageInput
                label="Comprobante de pago (Bucket Privado Seguro)"
                bucket="private"
                folder="topups"
                allowSvg={false}
                allowExternalUrl={false}
                value={receiptPath}
                onChange={setReceiptPath}
              />

              <button
                type="submit"
                disabled={submitting || Number(estimatedUsd) < 1}
                className="w-full rounded-xl alv-glow-btn py-3 text-sm font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Enviar Solicitud de Recarga
              </button>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
