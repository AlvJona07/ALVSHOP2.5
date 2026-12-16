"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  FlaskConical,
  Hash,
  Image as ImageIcon,
  Loader2,
  Mail,
  Play,
  RefreshCw,
  UserCheck,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface BinanceBotStats {
  configured: boolean;
  proxyConfigured: boolean;
  total_verified: number;
  total_usdt: number;
  last_24h_count: number;
  last_24h_usdt: number;
}

export default function BinancePaySubpage() {
  const [botStats, setBotStats] = useState<BinanceBotStats | null>(null);
  const [testingBinance, setTestingBinance] = useState(false);
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [togglingPublic, setTogglingPublic] = useState(false);

  // Datos de la cuenta Binance conectada
  const [accountUid, setAccountUid] = useState<number | null>(null);
  const [binancePayId, setBinancePayId] = useState<string | null>(null);
  const [binanceEmail, setBinanceEmail] = useState<string | null>(null);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [txLimit, setTxLimit] = useState<number>(20);
  const [txFilter, setTxFilter] = useState<"all" | "in" | "out">("all");
  const [hasLoadedRecent, setHasLoadedRecent] = useState<boolean>(false);

  // Laboratorio de pruebas
  const [labPurpose, setLabPurpose] = useState<"order" | "topup">("order");
  const [labTxId, setLabTxId] = useState("");
  const [labAmountsInput, setLabAmountsInput] = useState("0.79, 1.00, 5.00");
  const [labRunning, setLabRunning] = useState(false);
  const [labOcrLoading, setLabOcrLoading] = useState(false);
  const [labRecentLoading, setLabRecentLoading] = useState(false);
  const [labRecentTxs, setLabRecentTxs] = useState<
    Array<{
      orderId: string;
      transactionId: string;
      amount: string;
      currency: string;
      orderType: string;
      transactionTime: number;
      isIncoming: boolean;
      note?: string | null;
      description?: string;
      payerName?: string | null;
      payerBinanceId?: number | null;
      receiverName?: string | null;
      uid?: number | null;
    }>
  >([]);
  const [labResult, setLabResult] = useState<{
    found: boolean;
    formatValid: boolean;
    clientMessage?: string;
    transaction?: {
      orderId: string;
      transactionId: string;
      canonicalId: string;
      amount: string;
      currency: string;
      orderType: string;
      transactionTime: number;
      note?: string | null;
      description?: string;
      payerName?: string | null;
      receiverName?: string | null;
      uid?: number | null;
    };
    rules?: {
      isIncoming: boolean;
      isUsdt: boolean;
      notRedeemed: boolean;
    };
    results: Array<{ expectedUsdt: string; approved: boolean; reason: string }>;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLabRecentLoading(true);
    try {
      const [intRes, labRes] = await Promise.all([
        fetch("/api/admin/integrations", { cache: "no-store" }),
        fetch("/api/admin/binance-lab?recent=1&limit=20", { cache: "no-store" }),
      ]);
      if (intRes.ok) {
        const d = await intRes.json();
        setBotStats(d.binanceBot || null);
      }
      if (labRes.ok) {
        const lab = await labRes.json();
        setPublicEnabled(Boolean(lab.publicEnabled));
        setAccountUid(lab.accountUid ?? null);
        setBinancePayId(lab.binancePayId ?? null);
        setBinanceEmail(lab.binanceEmail ?? null);
        setLabRecentTxs(lab.recentTransactions || []);
        setRecentError(lab.recentError || null);
        setHasLoadedRecent(true);
      }
    } finally {
      setLabRecentLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function testConnection() {
    setTestingBinance(true);
    try {
      const res = await fetch("/api/binance/health");
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Fallo de conexión");
      if (d.accountUid) setAccountUid(d.accountUid);
      setRecentError(null);
      toast.success(
        `Conexión exitosa con Binance Core API (${d.transactionsFound} tx leídas${d.accountUid ? ` · UID ${d.accountUid}` : ""}).`
      );
      void loadRecentTxs(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error al conectar";
      setRecentError(msg);
      toast.error(msg);
    } finally {
      setTestingBinance(false);
    }
  }

  async function togglePublicSwitch(nextValue: boolean) {
    setTogglingPublic(true);
    try {
      const res = await fetch("/api/admin/binance-lab", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicEnabled: nextValue }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo cambiar el switch");
      setPublicEnabled(nextValue);
      toast.success(d.message || "Switch actualizado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setTogglingPublic(false);
    }
  }

  async function loadRecentTxs(silent = false, customLimit?: number) {
    const requestedLimit = Math.max(1, Math.min(100, Math.floor(customLimit ?? txLimit)));
    setLabRecentLoading(true);
    try {
      const res = await fetch(`/api/admin/binance-lab?recent=1&limit=${requestedLimit}`, {
        cache: "no-store",
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al leer Binance");
      if (d.accountUid) setAccountUid(d.accountUid);
      if (d.binancePayId !== undefined) setBinancePayId(d.binancePayId);
      if (d.binanceEmail !== undefined) setBinanceEmail(d.binanceEmail);
      setLabRecentTxs(d.recentTransactions || []);
      setRecentError(d.recentError || null);
      setHasLoadedRecent(true);
      if (d.recentError) {
        if (!silent) toast.error(d.recentError);
      } else if (!silent) {
        toast.success(
          `${(d.recentTransactions || []).length} transacciones recientes leídas (límite: ${requestedLimit}).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error";
      setRecentError(msg);
      if (!silent) toast.error(msg);
    } finally {
      setLabRecentLoading(false);
    }
  }

  function copyValue(label: string, val: string) {
    void navigator.clipboard.writeText(val);
    toast.success(`${label} copiado: ${val}`);
  }

  async function handleOcrTest(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLabOcrLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", labPurpose);
      const res = await fetch("/api/binance/ocr", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "No se pudo leer la captura.");
        return;
      }
      if (d.transactionId) {
        setLabTxId(d.transactionId);
        toast.success(`OCR detectó ID: ${d.transactionId}`);
      }
    } catch {
      toast.error("Error al analizar la captura con OCR.");
    } finally {
      setLabOcrLoading(false);
      e.target.value = "";
    }
  }

  async function runSimulation(e: React.FormEvent) {
    e.preventDefault();
    const amounts = labAmountsInput
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!labTxId.trim() || amounts.length === 0) {
      toast.error("Ingresa un Transaction ID y al menos un monto USDT.");
      return;
    }
    setLabRunning(true);
    setLabResult(null);
    try {
      const res = await fetch("/api/admin/binance-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: labTxId.trim(),
          amounts,
          purpose: labPurpose,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al simular");
      setLabResult(d);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setLabRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/integraciones"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a 5.13 Integraciones
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Zap className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                Bot Verificador Binance Pay + Motor OCR
              </h1>
              <p className="text-xs text-slate-400">
                GET /sapi/v1/pay/transactions · Firma HMAC-SHA256 · Idempotencia UNIQUE + Redis Lock
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer transition ${
              publicEnabled
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300"
            }`}
          >
            <input
              type="checkbox"
              disabled={togglingPublic}
              checked={publicEnabled}
              onChange={(e) => void togglePublicSwitch(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>{publicEnabled ? "Bot Público: ACTIVO" : "Bot Público: PAUSADO"}</span>
          </label>

          <button
            type="button"
            disabled={testingBinance}
            onClick={() => void testConnection()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-black text-slate-950"
          >
            <Activity className="h-3.5 w-3.5" /> Probar Conexión
          </button>
        </div>
      </div>

      {/* Identidad de la Cuenta Binance Conectada */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="alv-card rounded-2xl p-4 border border-amber-500/25 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <UserCheck className="h-3.5 w-3.5 text-amber-400" /> ID de Cuenta Binance (UID)
            </p>
            <p className="text-base font-black font-mono text-white truncate mt-0.5">
              {accountUid ? String(accountUid) : "Pendiente de lectura"}
            </p>
          </div>
          {accountUid && (
            <button
              type="button"
              onClick={() => copyValue("UID Binance", String(accountUid))}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 p-2 text-amber-300 shrink-0"
              title="Copiar UID"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="alv-card rounded-2xl p-4 border border-sky-500/25 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <Hash className="h-3.5 w-3.5 text-sky-400" /> Binance Pay ID (Tienda)
            </p>
            <p className="text-base font-black font-mono text-sky-300 truncate mt-0.5">
              {binancePayId || "No configurado en 5.2"}
            </p>
          </div>
          {binancePayId && (
            <button
              type="button"
              onClick={() => copyValue("Binance Pay ID", binancePayId)}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 p-2 text-sky-300 shrink-0"
              title="Copiar Pay ID"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="alv-card rounded-2xl p-4 border border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <Mail className="h-3.5 w-3.5 text-slate-400" /> Correo Binance Receptor
            </p>
            <p className="text-sm font-bold text-slate-200 truncate mt-0.5">
              {binanceEmail || "No configurado en 5.2"}
            </p>
          </div>
          {binanceEmail && (
            <button
              type="button"
              onClick={() => copyValue("Correo Binance", binanceEmail)}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 p-2 text-slate-300 shrink-0"
              title="Copiar correo"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Estadísticas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Comprobantes Validados</p>
          <p className="text-xl font-black text-white">{botStats?.total_verified || 0}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Volumen Total USDT</p>
          <p className="text-xl font-black text-amber-300">
            {Number(botStats?.total_usdt || 0).toFixed(2)} USDT
          </p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Últimas 24h (Tx)</p>
          <p className="text-xl font-black text-sky-300">{botStats?.last_24h_count || 0}</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400">Proxy IP Estática</p>
          <p className="text-xs font-bold text-emerald-300 mt-1">
            {botStats?.proxyConfigured ? "Proxy Fijo Activo" : "Directo (local)"}
          </p>
        </div>
      </div>

      {/* Prueba Directa: Visor de Últimas Transacciones de la Cuenta (sin escribir ID) */}
      <section className="alv-card rounded-2xl p-6 border border-amber-500/30 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              Prueba del Bot · Últimas Transacciones de tu Cuenta Binance Pay
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Consulta directamente los movimientos reales de tu cuenta sin necesidad de escribir ningún ID. Elige cuántas transacciones ver (1 a 100).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Botones rápidos de cantidad */}
            <div className="inline-flex items-center rounded-xl bg-[#0D1117] border border-slate-800 p-1">
              {[10, 20, 30, 50, 100].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => {
                    setTxLimit(qty);
                    void loadRecentTxs(false, qty);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    txLimit === qty
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {qty}
                </button>
              ))}
            </div>

            {/* Cantidad personalizada */}
            <input
              type="number"
              min={1}
              max={100}
              value={txLimit}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setTxLimit(Math.max(1, Math.min(100, v)));
              }}
              title="Cantidad personalizada (1 a 100)"
              className="w-16 rounded-xl bg-[#0D1117] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white text-center"
            />

            <button
              type="button"
              disabled={labRecentLoading}
              onClick={() => void loadRecentTxs(false, txLimit)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-50"
            >
              {labRecentLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Ver Últimas {txLimit} Tx
            </button>
          </div>
        </div>

        {/* Filtro Entrantes / Salientes */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex items-center gap-1.5">
            {(
              [
                { key: "all", label: `Todas (${labRecentTxs.length})` },
                {
                  key: "in",
                  label: `Entrantes (${labRecentTxs.filter((t) => t.isIncoming).length})`,
                },
                {
                  key: "out",
                  label: `Salientes (${labRecentTxs.filter((t) => !t.isIncoming).length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setTxFilter(f.key)}
                className={`rounded-lg px-2.5 py-1 font-bold border transition ${
                  txFilter === f.key
                    ? "bg-sky-500/20 border-sky-400/50 text-sky-300"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-slate-500">
            Endpoint en vivo: GET /sapi/v1/pay/transactions?limit={txLimit}
          </span>
        </div>

        {recentError && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-300">No se pudieron leer las transacciones de Binance</p>
              <p className="mt-0.5 text-[11px] text-rose-200/90">{recentError}</p>
            </div>
          </div>
        )}

        {!recentError && hasLoadedRecent && labRecentTxs.length === 0 && !labRecentLoading && (
          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-5 text-center text-xs text-slate-400">
            Binance respondió correctamente, pero no se encontraron movimientos recientes de <strong>Binance Pay</strong> en los últimos 30 días para esta cuenta.
          </div>
        )}

        {labRecentTxs.length > 0 && (
          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-2">
            <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
              {labRecentTxs
                .filter((tx) =>
                  txFilter === "all" ? true : txFilter === "in" ? tx.isIncoming : !tx.isIncoming
                )
                .map((tx) => (
                  <div
                    key={`${tx.orderId}-${tx.transactionId}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-[#111827] border border-slate-800 px-3.5 py-2.5 text-[11px]"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-bold ${
                            tx.isIncoming
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {tx.isIncoming ? "ENTRANTE" : "SALIENTE"} {tx.amount} {tx.currency}
                        </span>
                        <code className="font-mono text-sky-300 font-bold">{tx.orderId}</code>
                        <button
                          type="button"
                          onClick={() => copyValue("Order ID", tx.orderId)}
                          className="text-slate-400 hover:text-sky-300"
                          title="Copiar Order ID"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <span className="text-slate-500 font-mono text-[10px]">
                          Tx: {tx.transactionId}
                        </span>
                        {tx.transactionTime ? (
                          <span className="text-slate-500 text-[10px]">
                            · {new Date(tx.transactionTime).toLocaleString("es-VE")}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                          <FileText className="h-3 w-3 text-amber-400 shrink-0" />
                          Descripción:{" "}
                          <span className="text-white font-normal">
                            {tx.note || tx.description || tx.orderType || "Sin nota"}
                          </span>
                        </span>
                        {tx.payerName && (
                          <span className="text-slate-400">
                            · Remitente: <strong className="text-slate-200">{tx.payerName}</strong>
                          </span>
                        )}
                        {tx.receiverName && !tx.isIncoming && (
                          <span className="text-slate-400">
                            · Destinatario: <strong className="text-slate-200">{tx.receiverName}</strong>
                          </span>
                        )}
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {tx.orderType}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setLabTxId(tx.orderId);
                        const absAmt = Math.abs(Number(tx.amount || 0));
                        if (absAmt > 0) {
                          setLabAmountsInput(
                            `${Math.max(0.5, Number((absAmt - 0.5).toFixed(2)))}, ${absAmt.toFixed(2)}, ${(absAmt + 1).toFixed(2)}`
                          );
                        }
                        toast.info(`ID ${tx.orderId} cargado en el simulador.`);
                      }}
                      className="rounded-lg bg-sky-600 hover:bg-sky-500 px-3 py-1.5 text-[10px] font-bold text-white shrink-0 self-start sm:self-center"
                    >
                      Probar en Simulador
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* Laboratorio de Pruebas (Simulador opcional de montos por ID) */}
      <section className="alv-card rounded-2xl p-6 border border-sky-500/30 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-sky-300">
                Simulador de Reglas y Montos (Opcional · Sin Acreditar)
              </h2>
              <p className="text-xs text-slate-400">
                Prueba capturas OCR o verifica cómo reaccionaría el bot ante un ID y varios montos USDT sin afectar saldo ni pedidos.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={runSimulation} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-300">Flujo a probar</label>
            <select
              value={labPurpose}
              onChange={(e) => setLabPurpose(e.target.value as "order" | "topup")}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-2.5 py-2 text-xs text-white"
            >
              <option value="order">Pedido (Checkout)</option>
              <option value="topup">Recarga Saldo</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="text-[11px] font-bold text-slate-300">
              Transaction ID / Order ID
            </label>
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                value={labTxId}
                onChange={(e) => setLabTxId(e.target.value)}
                placeholder="Ej: 470832461596123136 o P_..."
                className="flex-1 min-w-0 rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs font-mono text-white"
              />
              <label
                className="inline-flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs text-amber-300 cursor-pointer shrink-0"
                title="Probar lectura OCR con una captura"
              >
                {labOcrLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  onChange={handleOcrTest}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="text-[11px] font-bold text-slate-300">
              Monto(s) USDT a simular (separados por coma)
            </label>
            <input
              type="text"
              value={labAmountsInput}
              onChange={(e) => setLabAmountsInput(e.target.value)}
              placeholder="Ej: 0.79, 1.00, 5.00, 10.00"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs font-mono text-white"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={labRunning}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl alv-glow-btn px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {labRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Simular
            </button>
          </div>
        </form>

        {labResult && (
          <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-4 space-y-3 text-xs">
            {!labResult.found ? (
              <div className="flex items-start gap-2 text-amber-300">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Transacción no encontrada en Binance Pay</p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Mensaje que vería el cliente: «{labResult.clientMessage}»
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="space-y-0.5">
                    <p className="font-bold text-white">
                      Transacción localizada:{" "}
                      <code className="text-sky-300">{labResult.transaction?.orderId}</code>{" "}
                      <span className="text-slate-400">({labResult.transaction?.transactionId})</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Monto real:{" "}
                      <strong className="text-amber-300">
                        {labResult.transaction?.amount} {labResult.transaction?.currency}
                      </strong>{" "}
                      · Tipo: <strong>{labResult.transaction?.orderType}</strong>
                      {labResult.transaction?.transactionTime
                        ? ` · ${new Date(labResult.transaction.transactionTime).toLocaleString("es-VE")}`
                        : ""}
                    </p>
                    <p className="text-[11px] text-amber-200">
                      Descripción del pago:{" "}
                      <strong className="text-white">
                        {labResult.transaction?.note ||
                          labResult.transaction?.description ||
                          "Sin nota/descripción"}
                      </strong>
                      {labResult.transaction?.payerName
                        ? ` · Remitente: ${labResult.transaction.payerName}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span
                      className={`rounded-full px-2 py-0.5 border ${
                        labResult.rules?.isIncoming
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      }`}
                    >
                      {labResult.rules?.isIncoming ? "✓ Entrante" : "✗ Saliente"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 border ${
                        labResult.rules?.isUsdt
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      }`}
                    >
                      {labResult.rules?.isUsdt ? "✓ USDT" : "✗ No USDT"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 border ${
                        labResult.rules?.notRedeemed
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      }`}
                    >
                      {labResult.rules?.notRedeemed ? "✓ Sin usar en BD" : "✗ Ya usado (REDEEMED)"}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {labResult.results.map((r, idx) => (
                    <div
                      key={`${r.expectedUsdt}-${idx}`}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                        r.approved
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                      }`}
                    >
                      <span className="font-mono font-bold">
                        Monto esperado: {r.expectedUsdt} USDT
                      </span>
                      <span className="flex items-center gap-1.5">
                        {r.approved ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        )}
                        {r.reason}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
