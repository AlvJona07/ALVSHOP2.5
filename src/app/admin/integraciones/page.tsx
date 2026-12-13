"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Flame,
  Gamepad2,
  Layers,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";

interface BinanceBotStats {
  configured: boolean;
  proxyConfigured: boolean;
  total_verified: number;
  total_usdt: number;
  last_24h_count: number;
}

interface IntegrationRow {
  id: string;
  name: string;
  kind: "player_validator" | "provider" | "webhook";
  base_url: string | null;
  http_method: string;
  is_active: boolean;
  last_status: string | null;
}

interface ApprovedRow {
  id: string;
  is_approved: boolean;
}

export default function AdminIntegrationsHubPage() {
  const [loading, setLoading] = useState(true);

  const [raInfo, setRaInfo] = useState<{
    isActive: boolean;
    hasKey: boolean;
    lastStatus: string | null;
    approvedCount: number;
  }>({ isActive: false, hasKey: false, lastStatus: null, approvedCount: 0 });

  const [hexzInfo, setHexzInfo] = useState<{
    isActive: boolean;
    hasKey: boolean;
    isSandbox: boolean;
    lastStatus: string | null;
    approvedCount: number;
  }>({ isActive: false, hasKey: false, isSandbox: false, lastStatus: null, approvedCount: 0 });

  const [relsInfo, setRelsInfo] = useState<{
    isActive: boolean;
    hasKey: boolean;
    lastStatus: string | null;
    approvedCount: number;
  }>({ isActive: false, hasKey: false, lastStatus: null, approvedCount: 0 });

  const [botStats, setBotStats] = useState<BinanceBotStats | null>(null);
  const [binancePublicEnabled, setBinancePublicEnabled] = useState(false);

  const [customIntegrations, setCustomIntegrations] = useState<IntegrationRow[]>([]);

  // Modal otros conectores sin código
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"player_validator" | "provider">("provider");
  const [baseUrl, setBaseUrl] = useState("");
  const [httpMethod, setHttpMethod] = useState("POST");
  const [apiKeyValue, setApiKeyValue] = useState("");
  const [bodyTemplate, setBodyTemplate] = useState('{\n  "uid": "{{player_id}}"\n}');

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const [intRes, raRes, hexzRes, relsRes, labRes] = await Promise.all([
        fetch("/api/admin/integrations", { cache: "no-store" }),
        fetch("/api/admin/recargas-america", { cache: "no-store" }),
        fetch("/api/admin/hexz", { cache: "no-store" }),
        fetch("/api/admin/rels", { cache: "no-store" }),
        fetch("/api/admin/binance-lab", { cache: "no-store" }),
      ]);

      if (intRes.ok) {
        const d = await intRes.json();
        setBotStats(d.binanceBot || null);
        setCustomIntegrations(
          (d.integrations || []).filter(
            (i: IntegrationRow) =>
              !(i.base_url || "").includes("app.relsstore.pe") &&
              !(i.base_url || "").includes("panel.recargasamerica.com") &&
              !(i.base_url || "").includes("distribution.hexzrecargas.com")
          )
        );
      }

      if (raRes.ok) {
        const d = await raRes.json();
        setRaInfo({
          isActive: Boolean(d.integration?.is_active),
          hasKey: Boolean(d.hasApiKey),
          lastStatus: d.integration?.last_status || null,
          approvedCount: (d.approvedProducts || []).filter((a: ApprovedRow) => a.is_approved).length,
        });
      }

      if (hexzRes.ok) {
        const d = await hexzRes.json();
        setHexzInfo({
          isActive: Boolean(d.integration?.is_active),
          hasKey: Boolean(d.hasApiKey),
          isSandbox: Boolean(d.isSandbox),
          lastStatus: d.integration?.last_status || null,
          approvedCount: (d.approvedProducts || []).filter((a: ApprovedRow) => a.is_approved).length,
        });
      }

      if (relsRes.ok) {
        const d = await relsRes.json();
        setRelsInfo({
          isActive: Boolean(d.integration?.is_active),
          hasKey: Boolean(d.hasApiKey),
          lastStatus: d.integration?.last_status || null,
          approvedCount: (d.approvedProducts || []).filter((a: ApprovedRow) => a.is_approved).length,
        });
      }

      if (labRes.ok) {
        const d = await labRes.json();
        setBinancePublicEnabled(Boolean(d.publicEnabled));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  async function saveIntegration(e: React.FormEvent) {
    e.preventDefault();
    let parsedTemplate = {};
    try {
      parsedTemplate = JSON.parse(bodyTemplate || "{}");
    } catch {
      toast.error("El JSON del cuerpo no es válido.");
      return;
    }

    const res = await fetch("/api/admin/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        kind,
        base_url: baseUrl.trim(),
        http_method: httpMethod,
        body_template: parsedTemplate,
        apiKey: apiKeyValue.trim() || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Error al registrar proveedor");
      return;
    }
    toast.success("Integración guardada con protección Anti-SSRF y llave cifrada AES-256-GCM.");
    setModalOpen(false);
    setName("");
    setBaseUrl("");
    setApiKeyValue("");
    await loadHub();
  }

  async function testProvider(id: string) {
    const res = await fetch("/api/admin/integrations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ integrationId: id, sampleVars: { player_id: "123456789" } }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Prueba bloqueada o fallida");
    } else {
      toast.success(`Respuesta HTTP ${d.status} recibida del proveedor externo.`);
    }
    await loadHub();
  }

  async function deleteIntegration(id: string) {
    await fetch(`/api/admin/integrations?id=${id}`, { method: "DELETE" });
    await loadHub();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white">
            5.13 Integraciones, APIs Externas y Bot Binance Pay
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Haz clic en cualquier API para entrar a su subpágina aislada con filtros detallados, requisitos por pedido y atajo rápido de resumen.
          </p>
        </div>
        <Link
          href="/admin/catalogo"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 text-xs font-bold text-sky-300 shrink-0"
        >
          Ir a 5.5 Catálogo <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sky-400 text-xs">
          <Loader2 className="h-5 w-5 animate-spin" /> Cargando integraciones...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. RecargasAmérica */}
          <Link
            href="/admin/integraciones/recargas-america"
            className="group alv-card alv-card-hover rounded-2xl p-6 border border-emerald-500/35 flex flex-col justify-between gap-5 transition"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                    <Gamepad2 className="h-6 w-6 text-emerald-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white group-hover:text-emerald-300 transition">
                      RecargasAmérica
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Recargas Directas por ID y PINs Digitales
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    raInfo.isActive
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {raInfo.isActive ? "HABILITADA" : "DESHABILITADA"}
                </span>
              </div>

              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-1 text-xs">
                <p className="text-slate-300">
                  Estado: <strong className="text-white">{raInfo.lastStatus || "Lista para sincronizar"}</strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  Productos aprobados para Catálogo:{" "}
                  <strong className="text-emerald-300">{raInfo.approvedCount}</strong> · Clave:{" "}
                  <strong className={raInfo.hasKey ? "text-emerald-400" : "text-amber-300"}>
                    {raInfo.hasKey ? "Activa" : "Pendiente"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs font-extrabold text-emerald-300">
              <span>Abrir filtros, requisitos y resumen rápido</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 2. Hexz Recargas */}
          <Link
            href="/admin/integraciones/hexz"
            className="group alv-card alv-card-hover rounded-2xl p-6 border border-violet-500/35 flex flex-col justify-between gap-5 transition"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center shrink-0">
                    <Layers className="h-6 w-6 text-violet-300" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white group-hover:text-violet-300 transition">
                      Hexz Recargas
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Catálogo Global (9,600+), EVO, Gift Cards y Likes FF
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    hexzInfo.isActive
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {hexzInfo.isActive ? "HABILITADA" : "DESHABILITADA"}
                </span>
              </div>

              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-1 text-xs">
                <p className="text-slate-300">
                  Estado: <strong className="text-white">{hexzInfo.lastStatus || "Lista para consultar"}</strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  Productos aprobados:{" "}
                  <strong className="text-violet-300">{hexzInfo.approvedCount}</strong> · Modo:{" "}
                  <strong className="text-sky-300">
                    {hexzInfo.hasKey ? (hexzInfo.isSandbox ? "Sandbox" : "LIVE HMAC-SHA256") : "Pendiente"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs font-extrabold text-violet-300">
              <span>Abrir buscador global, Likes FF y resumen rápido</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 3. Rels Store */}
          <Link
            href="/admin/integraciones/rels-store"
            className="group alv-card alv-card-hover rounded-2xl p-6 border border-sky-500/35 flex flex-col justify-between gap-5 transition"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-[#0066FF]/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                    <Flame className="h-6 w-6 text-sky-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white group-hover:text-sky-300 transition">
                      Rels Store · Free Fire
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Pases Booyah, Cajas, Fragmentos y Validador de ID FF
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    relsInfo.isActive
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {relsInfo.isActive ? "HABILITADA" : "DESHABILITADA"}
                </span>
              </div>

              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-1 text-xs">
                <p className="text-slate-300">
                  Estado: <strong className="text-white">{relsInfo.lastStatus || "Lista para consultar"}</strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  Productos aprobados:{" "}
                  <strong className="text-sky-300">{relsInfo.approvedCount}</strong> · Clave:{" "}
                  <strong className={relsInfo.hasKey ? "text-emerald-400" : "text-amber-300"}>
                    {relsInfo.hasKey ? "Activa" : "Pendiente"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs font-extrabold text-sky-400">
              <span>Abrir stock en vivo, regalos FF y resumen rápido</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 4. Bot Verificador Binance Pay */}
          <Link
            href="/admin/integraciones/binance-pay"
            className="group alv-card alv-card-hover rounded-2xl p-6 border border-amber-500/35 flex flex-col justify-between gap-5 transition"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Zap className="h-6 w-6 text-amber-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white group-hover:text-amber-300 transition">
                      Bot Verificador Binance Pay + OCR
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Validación automática USDT, Switch Público y Laboratorio
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    binancePublicEnabled
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-rose-500/15 text-rose-300 border-rose-500/35"
                  }`}
                >
                  {binancePublicEnabled ? "PÚBLICO ACTIVO" : "PÚBLICO PAUSADO"}
                </span>
              </div>

              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-1 text-xs">
                <p className="text-slate-300">
                  Validados: <strong className="text-white">{botStats?.total_verified || 0} tx</strong> · Volumen:{" "}
                  <strong className="text-amber-300">
                    {Number(botStats?.total_usdt || 0).toFixed(2)} USDT
                  </strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  API Key:{" "}
                  <strong className={botStats?.configured ? "text-emerald-400" : "text-amber-300"}>
                    {botStats?.configured ? "Configurada" : "Pendiente"}
                  </strong>{" "}
                  · Incluye Laboratorio de Pruebas seguro
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs font-extrabold text-amber-300">
              <span>Abrir Switch Público y Laboratorio de Pruebas</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>
        </div>
      )}

      {/* Otros Conectores Externos Sin Código */}
      <section className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" /> Otros Conectores Externos (Validadores ID / Proveedores)
            </h2>
            <p className="text-[11px] text-slate-400">
              Serialización JSON estricta, bloqueo DNS de IPs privadas y redirecciones manuales (Anti-SSRF)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-4 w-4" /> Conectar API Externa
          </button>
        </div>

        {customIntegrations.length === 0 ? (
          <div className="alv-card rounded-2xl p-6 text-center text-xs text-slate-500">
            No hay conectores externos adicionales registrados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customIntegrations.map((it) => (
              <div key={it.id} className="alv-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-sky-400">{it.kind}</span>
                    <h3 className="text-sm font-black text-white">{it.name}</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void testProvider(it.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <Play className="h-3 w-3" /> Probar
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteIntegration(it.id)}
                      className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs font-mono text-slate-400 truncate">
                  {it.http_method} {it.base_url}
                </p>
                {it.last_status && (
                  <p className="text-[11px] text-sky-300">Último estado: {it.last_status}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Conectar API Externa Sin Código"
        subtitle="Las llaves se cifran con AES-256-GCM y las URLs se validan contra SSRF"
      >
        <form onSubmit={saveIntegration} className="space-y-4 text-xs">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej: Proveedor SMM)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "player_validator" | "provider")}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-white"
            >
              <option value="provider">Proveedor Recargas / SMM</option>
              <option value="player_validator">Validador de Jugadores (ID)</option>
            </select>
            <select
              value={httpMethod}
              onChange={(e) => setHttpMethod(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-white"
            >
              <option value="POST">POST</option>
              <option value="GET">GET</option>
            </select>
          </div>
          <input
            type="url"
            required
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.proveedor.com/v1/endpoint"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 font-mono text-white"
          />
          <input
            type="password"
            value={apiKeyValue}
            onChange={(e) => setApiKeyValue(e.target.value)}
            placeholder="API Key / Bearer Token (opcional)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 font-mono text-white"
          />
          <div>
            <label className="text-slate-300 font-semibold">
              Plantilla JSON de Payload (variables: <code>{"{{player_id}}"}</code>)
            </label>
            <textarea
              rows={4}
              value={bodyTemplate}
              onChange={(e) => setBodyTemplate(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 font-mono text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl alv-glow-btn py-2.5 text-sm font-extrabold text-white"
          >
            Guardar Conector Seguro
          </button>
        </form>
      </Modal>
    </div>
  );
}
