"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  QrCode,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import type { PaymentMethodInfo } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

interface BinanceVerifierPanelProps {
  purpose: "topup" | "order";
  expectedUsdt: string;
  orderId?: string;
  binanceMethod?: PaymentMethodInfo | null;
  onVerified: (result: Record<string, unknown>) => void;
}

export function BinanceVerifierPanel({
  purpose,
  expectedUsdt,
  orderId,
  binanceMethod,
  onVerified,
}: BinanceVerifierPanelProps) {
  const [tab, setTab] = useState<"text" | "ocr">("text");
  const [txId, setTxId] = useState("");
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [ocrPreviewData, setOcrPreviewData] = useState<{
    transactionId?: string;
    amount?: string;
    currency?: string;
  } | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearInterval(retryTimerRef.current);
    };
  }, []);

  function copyValue(text: string, label: string) {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copiado al portapapeles`);
  }

  async function handleOcrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setOcrLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", purpose);
      const res = await fetch("/api/binance/ocr", { method: "POST", body: fd });
      const data = await res.json();
      if (data.receiptPath) {
        setReceiptPath(data.receiptPath);
      }
      if (!res.ok) {
        setErrorMessage(
          data.error ||
            "No pudimos leer los datos con claridad. Por favor, sube una captura más nítida o ingresa el Transaction ID a mano."
        );
        return;
      }
      setOcrPreviewData(data);
      if (data.transactionId) {
        setTxId(data.transactionId);
        toast.success("Transaction ID extraído de la captura. Verificando con Binance...");
        await verifyTransaction(data.transactionId, data.receiptPath || null);
      }
    } catch {
      setErrorMessage(
        "No pudimos leer los datos con claridad. Por favor, sube una captura más nítida o ingresa el Transaction ID a mano."
      );
    } finally {
      setOcrLoading(false);
      e.target.value = "";
    }
  }

  async function verifyTransaction(candidateId?: string, overrideReceiptPath?: string | null) {
    const cleanId = (candidateId ?? txId).trim();
    if (!cleanId) {
      toast.error("Ingresa el Transaction ID de Binance Pay o sube una captura legible.");
      return;
    }
    if (retryTimerRef.current) {
      clearInterval(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setRetryCountdown(null);
    setErrorMessage(null);
    setVerifying(true);

    try {
      const res = await fetch("/api/binance/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: cleanId,
          purpose,
          orderId,
          expectedUsdt,
          receiptPath: overrideReceiptPath !== undefined ? overrideReceiptPath : receiptPath,
        }),
      });
      const data = await res.json();

      if (res.status === 202 && data.code === "NOT_YET_REFLECTED") {
        setErrorMessage(data.error);
        let sec = 10;
        setRetryCountdown(sec);
        retryTimerRef.current = setInterval(() => {
          sec -= 1;
          if (sec <= 0) {
            if (retryTimerRef.current) clearInterval(retryTimerRef.current);
            retryTimerRef.current = null;
            setRetryCountdown(null);
            void verifyTransaction(cleanId);
          } else {
            setRetryCountdown(sec);
          }
        }, 1000);
        return;
      }

      if (!res.ok) {
        setErrorMessage(data.error || "No se pudo validar el comprobante.");
        return;
      }

      toast.success(
        data.message || "¡Comprobante de Binance Pay registrado correctamente!"
      );
      onVerified(data);
    } catch {
      setErrorMessage("Error de conexión al registrar el comprobante de Binance Pay.");
    } finally {
      setVerifying(false);
    }
  }

  const payId = binanceMethod?.binance_pay_id || "Configurar en Admin";
  const payEmail = binanceMethod?.binance_email;

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[#0D1117] border border-amber-500/30 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <ShieldCheck className="h-4 w-4" /> Bot Verificador Binance Pay (&lt; 3s)
          </span>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
            0% Comisión
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div className="space-y-2">
            <div>
              <p className="text-[11px] text-slate-400">Monto exacto a enviar</p>
              <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold text-white">{expectedUsdt} USDT</span>
                <button
                  type="button"
                  onClick={() => copyValue(expectedUsdt, "Monto")}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <p className="text-[11px] text-slate-400">Binance Pay ID receptor</p>
              <div className="flex items-center gap-2">
                <code className="text-sm font-mono font-bold text-sky-400">{payId}</code>
                <button
                  type="button"
                  onClick={() => copyValue(payId, "Pay ID")}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {payEmail && (
              <div>
                <p className="text-[11px] text-slate-400">Correo Binance alternativo</p>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-200 truncate">{payEmail}</span>
                  <button
                    type="button"
                    onClick={() => copyValue(payEmail, "Correo Binance")}
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl bg-[#111827] border border-slate-800 p-3">
            {binanceMethod?.qr_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={binanceMethod.qr_image_url}
                alt="QR Binance Pay"
                className="h-28 w-28 rounded-lg object-contain bg-white p-1"
              />
            ) : (
              <div className="h-24 w-24 rounded-lg bg-slate-900 border border-slate-700 flex flex-col items-center justify-center text-slate-400 gap-1">
                <QrCode className="h-10 w-10 text-amber-400" />
                <span className="text-[10px]">QR Binance Pay</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selector Multimodal: Texto directo o Captura OCR */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0D1117] p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setTab("text")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
            tab === "text" ? "bg-[#0066FF] text-white" : "text-slate-400 hover:text-white"
          )}
        >
          <Keyboard className="h-3.5 w-3.5" /> Pegar Transaction ID
        </button>
        <button
          type="button"
          onClick={() => setTab("ocr")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
            tab === "ocr" ? "bg-[#0066FF] text-white" : "text-slate-400 hover:text-white"
          )}
        >
          <ImageIcon className="h-3.5 w-3.5" /> Subir Captura (OCR)
        </button>
      </div>

      {tab === "ocr" && (
        <div className="space-y-2">
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-[#0D1117] p-5 cursor-pointer hover:border-amber-400 transition">
            {ocrLoading ? (
              <div className="flex items-center gap-2 text-amber-300 text-xs">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analizando comprobante con motor OCR...</span>
              </div>
            ) : (
              <>
                <ImageIcon className="h-6 w-6 text-amber-400" />
                <span className="text-xs text-slate-300 text-center">
                  Sube tu captura de pantalla de Binance Pay (PNG/JPG) para extraer el{" "}
                  <strong>Transaction ID</strong> automáticamente
                </span>
              </>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              onChange={handleOcrUpload}
              disabled={ocrLoading || verifying}
              className="hidden"
            />
          </label>
          {ocrPreviewData && (
            <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 text-[11px] text-slate-300 flex flex-wrap gap-3">
              <span>
                ID detectado: <strong className="text-sky-400">{ocrPreviewData.transactionId || "—"}</strong>
              </span>
              {ocrPreviewData.amount && (
                <span>
                  Monto leído: <strong>{ocrPreviewData.amount} {ocrPreviewData.currency || "USDT"}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300">
          Transaction ID / Order ID de Binance Pay
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={txId}
            onChange={(e) => setTxId(e.target.value)}
            placeholder="Ej: 294817263548192038"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#0066FF] focus:outline-none"
          />
          <button
            type="button"
            disabled={verifying || ocrLoading}
            onClick={() => verifyTransaction()}
            className="rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 flex items-center gap-1.5 shrink-0"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Verificando...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" /> Validar Pago
              </>
            )}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 p-3 flex items-start gap-2.5 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>{errorMessage}</p>
            {retryCountdown !== null && (
              <p className="text-amber-300 font-semibold">
                Reintentando automáticamente en {retryCountdown}s...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
