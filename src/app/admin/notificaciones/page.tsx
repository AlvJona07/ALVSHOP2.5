"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  CheckCircle2,
  FolderTree,
  Loader2,
  Megaphone,
  Save,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface EventCfg {
  enabled: boolean;
  title: string;
  body: string;
}

interface GlobalSettings {
  push_enabled: boolean;
  prompt_users_enabled: boolean;
  events_config: Record<string, EventCfg>;
}

interface CatalogPushItem {
  id: string;
  parent_id: string | null;
  parent_name: string | null;
  level: "product" | "subproduct";
  name: string;
  slug: string;
  image_url: string | null;
  is_active: boolean;
  push_enabled: boolean;
  push_trigger: "paid" | "completed" | "both";
  push_title: string;
  push_body: string;
}

interface BroadcastLog {
  id: string;
  audience: string;
  title: string;
  body: string;
  url: string | null;
  total_devices: number;
  sent_count: number;
  failed_count: number;
  created_at: string;
}

interface Stats {
  totalDevices: number;
  adminDevices: number;
  userDevices: number;
  vapidConfigured: boolean;
  totalSellable: number;
  linkedSellable: number;
}

const EVENT_META: {
  key: string;
  group: string;
  label: string;
  target: string;
  vars: string;
}[] = [
  {
    key: "support_new_ticket",
    group: "Soporte en Vivo",
    label: "Nuevo Ticket de Soporte",
    target: "Administradores",
    vars: "{ticket}, {motivo}",
  },
  {
    key: "support_reply_user",
    group: "Soporte en Vivo",
    label: "Respuesta del Admin al Cliente",
    target: "Cliente / Invitado",
    vars: "{ticket}, {mensaje}",
  },
  {
    key: "support_reply_admin",
    group: "Soporte en Vivo",
    label: "Respuesta del Cliente al Admin",
    target: "Administradores",
    vars: "{ticket}, {mensaje}",
  },
  {
    key: "order_created",
    group: "Pedidos y Entregas",
    label: "Pedido Nuevo Pendiente",
    target: "Administradores",
    vars: "{pedido}, {producto}, {monto}",
  },
  {
    key: "order_paid",
    group: "Pedidos y Entregas",
    label: "Pago Confirmado (Procesando)",
    target: "Cliente",
    vars: "{pedido}, {producto}, {monto}",
  },
  {
    key: "order_completed",
    group: "Pedidos y Entregas",
    label: "Pedido Completado / Entregado",
    target: "Cliente",
    vars: "{pedido}, {producto}, {monto}",
  },
  {
    key: "order_rejected",
    group: "Pedidos y Entregas",
    label: "Pedido Rechazado",
    target: "Cliente",
    vars: "{pedido}, {producto}",
  },
  {
    key: "topup_created",
    group: "Billetera y Recargas",
    label: "Nueva Solicitud de Recarga Manual",
    target: "Administradores",
    vars: "{monto}",
  },
  {
    key: "topup_approved",
    group: "Billetera y Recargas",
    label: "Recarga de Saldo Acreditada",
    target: "Cliente",
    vars: "{monto}",
  },
  {
    key: "feed_new_post",
    group: "Comunidad y Feed",
    label: "Nueva Publicación Pendiente",
    target: "Administradores",
    vars: "",
  },
  {
    key: "feed_like",
    group: "Comunidad y Feed",
    label: "Nuevo Me Gusta (Like)",
    target: "Administradores",
    vars: "",
  },
  {
    key: "feed_comment",
    group: "Comunidad y Feed",
    label: "Nuevo Comentario",
    target: "Administradores",
    vars: "",
  },
];

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function AdminNotificacionesPage() {
  const [tab, setTab] = useState<"global" | "catalog" | "broadcast">("global");
  const [loading, setLoading] = useState(true);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [fillingMissing, setFillingMissing] = useState(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [subscribingDevice, setSubscribingDevice] = useState(false);
  const [testingDevice, setTestingDevice] = useState(false);
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);

  const [settings, setSettings] = useState<GlobalSettings>({
    push_enabled: true,
    prompt_users_enabled: true,
    events_config: {},
  });
  const [stats, setStats] = useState<Stats>({
    totalDevices: 0,
    adminDevices: 0,
    userDevices: 0,
    vapidConfigured: false,
    totalSellable: 0,
    linkedSellable: 0,
  });
  const [catalogItems, setCatalogItems] = useState<CatalogPushItem[]>([]);
  const [broadcastLogs, setBroadcastLogs] = useState<BroadcastLog[]>([]);

  // Filtros catálogo
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<"all" | "missing" | "linked">("all");

  // Formulario Broadcast
  const [audience, setAudience] = useState<"all" | "customers" | "resellers" | "admins">("all");
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const [bUrl, setBUrl] = useState("/tienda");
  const [bItemId, setBItemId] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const checkDeviceStatus = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      return;
    }
    if (Notification.permission === "granted") {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setDeviceSubscribed(Boolean(sub));
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo cargar la configuración");
      const d = await res.json();
      setSettings(d.settings);
      setStats(d.stats);
      setCatalogItems(d.catalogItems || []);
      setBroadcastLogs(d.broadcastLogs || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error cargando notificaciones");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void checkDeviceStatus();
  }, [loadData, checkDeviceStatus]);

  async function enablePushHere() {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      toast.error("Este navegador no soporta Web Push.");
      return;
    }
    setSubscribingDevice(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("Permiso de notificaciones denegado en el navegador.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) throw new Error("Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY en Vercel.");

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("No se pudo guardar la suscripción");
      setDeviceSubscribed(true);
      toast.success("¡Notificaciones activadas en este dispositivo!");
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error activando Push");
    } finally {
      setSubscribingDevice(false);
    }
  }

  async function testPushHere() {
    setTestingDevice(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo enviar la prueba");
      toast.success("Notificación de prueba enviada. Revisa la bandeja de tu PC o celular.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al probar");
    } finally {
      setTestingDevice(false);
    }
  }

  async function saveGlobal() {
    setSavingGlobal(true);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_global",
          push_enabled: settings.push_enabled,
          prompt_users_enabled: settings.prompt_users_enabled,
          events_config: settings.events_config,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Error guardando configuración");
      toast.success("Configuración global de notificaciones guardada para todos.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSavingGlobal(false);
    }
  }

  async function saveCatalogItem(item: CatalogPushItem) {
    setSavingItemId(item.id);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_catalog_item",
          itemId: item.id,
          push_enabled: item.push_enabled,
          push_trigger: item.push_trigger,
          push_title: item.push_title,
          push_body: item.push_body,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success(`Notificación vinculada a "${item.name}" guardada.`);
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSavingItemId(null);
    }
  }

  async function fillMissingCatalog() {
    setFillingMissing(true);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fill_missing_catalog" }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Error al vincular");
      toast.success(`Listo: ${d.updated ?? 0} producto(s)/subproducto(s) vinculados automáticamente.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setFillingMissing(false);
    }
  }

  async function sendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!bTitle.trim() || !bBody.trim()) {
      toast.error("Completa título y mensaje.");
      return;
    }
    setSendingBroadcast(true);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          title: bTitle.trim(),
          body: bBody.trim(),
          url: bUrl.trim() || "/tienda",
          catalogItemId: bItemId || null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Error enviando aviso");
      toast.success(
        `Aviso enviado: ${d.delivery?.sent ?? 0} de ${d.delivery?.total ?? 0} dispositivos alcanzados.`
      );
      setBTitle("");
      setBBody("");
      setBItemId("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error enviando aviso");
    } finally {
      setSendingBroadcast(false);
    }
  }

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogItems.filter((it) => {
      const isLinked =
        it.push_enabled && it.push_title.trim().length > 0 && it.push_body.trim().length > 0;
      if (catFilter === "missing" && isLinked) return false;
      if (catFilter === "linked" && !isLinked) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.parent_name || "").toLowerCase().includes(q)
      );
    });
  }, [catalogItems, search, catFilter]);

  function updateItemField<K extends keyof CatalogPushItem>(
    id: string,
    key: K,
    value: CatalogPushItem[K]
  ) {
    setCatalogItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [key]: value } : it))
    );
  }

  function updateEventField(key: string, patch: Partial<EventCfg>) {
    setSettings((prev) => {
      const current: EventCfg = prev.events_config[key] ?? {
        enabled: true,
        title: "",
        body: "",
      };
      return {
        ...prev,
        events_config: {
          ...prev.events_config,
          [key]: {
            ...current,
            ...patch,
          },
        },
      };
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-400 text-xs gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando centro de notificaciones...
      </div>
    );
  }

  const missingCount = Math.max(0, stats.totalSellable - stats.linkedSellable);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <BellRing className="h-6 w-6 text-sky-400" />
            5.15 Centro de Notificaciones Push (Estilo WhatsApp)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Configura las alertas globales para clientes y admins, vincula una notificación a cada producto/subproducto del catálogo y envía avisos masivos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!deviceSubscribed ? (
            <button
              type="button"
              disabled={subscribingDevice}
              onClick={enablePushHere}
              className="rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white flex items-center gap-2 disabled:opacity-50"
            >
              {subscribingDevice ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Smartphone className="h-4 w-4" />
              )}
              Activar Push en este Dispositivo
            </button>
          ) : (
            <button
              type="button"
              disabled={testingDevice}
              onClick={testPushHere}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white flex items-center gap-2 disabled:opacity-50"
            >
              {testingDevice ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              Probar Notificación Aquí
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas de estado */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Dispositivos Suscritos</p>
          <p className="text-2xl font-black text-white mt-1">{stats.totalDevices}</p>
          <p className="text-[10px] text-sky-400 mt-0.5">
            {stats.userDevices} clientes · {stats.adminDevices} admins
          </p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Cobertura del Catálogo</p>
          <p className="text-2xl font-black text-white mt-1">
            {stats.linkedSellable}/{stats.totalSellable}
          </p>
          <p className={cn("text-[10px] mt-0.5 font-bold", missingCount === 0 ? "text-emerald-400" : "text-amber-300")}>
            {missingCount === 0
              ? "100% productos vinculados"
              : `${missingCount} pendiente(s) por vincular`}
          </p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Llaves VAPID (Servidor)</p>
          <p className={cn("text-sm font-black mt-2 flex items-center gap-1.5", stats.vapidConfigured ? "text-emerald-400" : "text-rose-400")}>
            {stats.vapidConfigured ? (
              <>
                <CheckCircle2 className="h-4 w-4" /> Activas
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" /> Faltan en Vercel
              </>
            )}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">Web Push nativo PWA</p>
        </div>
        <div className="alv-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 font-semibold">Motor Push Global</p>
          <p className={cn("text-sm font-black mt-2", settings.push_enabled ? "text-sky-400" : "text-slate-500")}>
            {settings.push_enabled ? "ENCENDIDO" : "PAUSADO"}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Banner clientes: {settings.prompt_users_enabled ? "Activo" : "Oculto"}
          </p>
        </div>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setTab("global")}
          className={cn(
            "rounded-xl px-4 py-2 text-xs font-extrabold flex items-center gap-2 transition",
            tab === "global"
              ? "bg-[#0066FF] text-white"
              : "bg-[#111827] text-slate-300 hover:text-white border border-slate-800"
          )}
        >
          <BellRing className="h-4 w-4" /> Configuración Global (Para Todos)
        </button>
        <button
          type="button"
          onClick={() => setTab("catalog")}
          className={cn(
            "rounded-xl px-4 py-2 text-xs font-extrabold flex items-center gap-2 transition",
            tab === "catalog"
              ? "bg-[#0066FF] text-white"
              : "bg-[#111827] text-slate-300 hover:text-white border border-slate-800"
          )}
        >
          <FolderTree className="h-4 w-4" /> Notificaciones del Catálogo ({stats.linkedSellable}/{stats.totalSellable})
        </button>
        <button
          type="button"
          onClick={() => setTab("broadcast")}
          className={cn(
            "rounded-xl px-4 py-2 text-xs font-extrabold flex items-center gap-2 transition",
            tab === "broadcast"
              ? "bg-[#0066FF] text-white"
              : "bg-[#111827] text-slate-300 hover:text-white border border-slate-800"
          )}
        >
          <Megaphone className="h-4 w-4" /> Enviar Aviso Masivo
        </button>
      </div>

      {/* TAB 1: CONFIGURACIÓN GLOBAL */}
      {tab === "global" && (
        <div className="space-y-5">
          <div className="alv-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.push_enabled}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, push_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#0066FF]"
                />
                Activar Notificaciones Push para toda la plataforma
              </label>
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.prompt_users_enabled}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, prompt_users_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#0066FF]"
                />
                Mostrar aviso discreto a los usuarios para activar notificaciones estilo WhatsApp
              </label>
            </div>

            <button
              type="button"
              disabled={savingGlobal}
              onClick={saveGlobal}
              className="rounded-xl alv-glow-btn px-5 py-2.5 text-xs font-extrabold text-white flex items-center gap-2 shrink-0 disabled:opacity-50"
            >
              {savingGlobal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar Configuración Global
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {EVENT_META.map((meta) => {
              const cfg = settings.events_config[meta.key] || {
                enabled: true,
                title: "",
                body: "",
              };
              return (
                <div key={meta.key} className="alv-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                        {meta.group} · {meta.target}
                      </span>
                      <h3 className="text-sm font-black text-white">{meta.label}</h3>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={(e) =>
                          updateEventField(meta.key, { enabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#0066FF]"
                      />
                      {cfg.enabled ? "Activa" : "Apagada"}
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400">Título</label>
                      <input
                        type="text"
                        value={cfg.title}
                        onChange={(e) =>
                          updateEventField(meta.key, { title: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400">Mensaje</label>
                      <textarea
                        rows={2}
                        value={cfg.body}
                        onChange={(e) =>
                          updateEventField(meta.key, { body: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    {meta.vars && (
                      <p className="text-[10px] text-slate-500">
                        Variables disponibles: <code className="text-sky-300">{meta.vars}</code>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: NOTIFICACIONES POR PRODUCTO / SUBPRODUCTO */}
      {tab === "catalog" && (
        <div className="space-y-4">
          <div className="alv-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-400" />
                Vinculación obligatoria por Producto y Subproducto
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Cada producto o subproducto vendible dispara su propia notificación personalizada al pagar o completarse el pedido. Usa{" "}
                <code className="text-sky-300">{"{producto}"}</code>,{" "}
                <code className="text-sky-300">{"{pedido}"}</code> y{" "}
                <code className="text-sky-300">{"{monto}"}</code>.
              </p>
            </div>
            {missingCount > 0 && (
              <button
                type="button"
                disabled={fillingMissing}
                onClick={fillMissingCatalog}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 text-xs font-black flex items-center gap-2 shrink-0 disabled:opacity-50"
              >
                {fillingMissing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                Vincular automáticamente ({missingCount} faltantes)
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto o subproducto..."
                className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex gap-1.5">
              {(
                [
                  ["all", "Todos"],
                  ["missing", `Sin vincular (${missingCount})`],
                  ["linked", `Vinculados (${stats.linkedSellable})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCatFilter(val)}
                  className={cn(
                    "rounded-xl px-3 py-2 text-xs font-bold border transition",
                    catFilter === val
                      ? "bg-[#0066FF] border-[#0066FF] text-white"
                      : "bg-[#111827] border-slate-800 text-slate-300"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="alv-card rounded-2xl p-8 text-center text-xs text-slate-400">
              No hay productos o subproductos en esta vista.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCatalog.map((item) => {
                const isLinked =
                  item.push_enabled &&
                  item.push_title.trim().length > 0 &&
                  item.push_body.trim().length > 0;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "alv-card rounded-2xl p-4 space-y-3 border",
                      isLinked ? "border-emerald-500/25" : "border-amber-500/40"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {item.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="h-10 w-10 rounded-xl object-cover border border-slate-800"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-xl bg-slate-800 flex items-center justify-center text-xs font-black text-sky-400">
                            {item.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-black text-white truncate">
                              {item.name}
                            </span>
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                              {item.level === "subproduct" ? "Subproducto" : "Producto"}
                            </span>
                            {item.parent_name && (
                              <span className="text-[11px] text-slate-400">
                                en {item.parent_name}
                              </span>
                            )}
                          </div>
                          <p
                            className={cn(
                              "text-[10px] font-bold mt-0.5",
                              isLinked ? "text-emerald-400" : "text-amber-300"
                            )}
                          >
                            {isLinked
                              ? "Notificación vinculada correctamente"
                              : "Falta configurar título/mensaje de notificación"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.push_enabled}
                            onChange={(e) =>
                              updateItemField(item.id, "push_enabled", e.target.checked)
                            }
                            className="h-4 w-4 accent-[#0066FF]"
                          />
                          Activa
                        </label>
                        <select
                          value={item.push_trigger}
                          onChange={(e) =>
                            updateItemField(
                              item.id,
                              "push_trigger",
                              e.target.value as "paid" | "completed" | "both"
                            )
                          }
                          className="rounded-xl bg-[#0D1117] border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="completed">Al completar pedido</option>
                          <option value="paid">Al confirmar pago</option>
                          <option value="both">Al pagar y al completar</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-400">
                          Título de la notificación
                        </label>
                        <input
                          type="text"
                          value={item.push_title}
                          onChange={(e) =>
                            updateItemField(item.id, "push_title", e.target.value)
                          }
                          placeholder="Ej: ¡Tu recarga {producto} está lista!"
                          className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-400">
                          Mensaje de la notificación
                        </label>
                        <input
                          type="text"
                          value={item.push_body}
                          onChange={(e) =>
                            updateItemField(item.id, "push_body", e.target.value)
                          }
                          placeholder="Ej: Pedido {pedido}: {producto} fue entregado con éxito."
                          className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBItemId(item.id);
                          setBTitle(`🔥 Disponible ahora: ${item.name}`);
                          setBBody(
                            `Ya puedes adquirir ${item.name} en ALV SHOP con entrega rápida.`
                          );
                          setBUrl("/tienda");
                          setTab("broadcast");
                        }}
                        className="rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-300 flex items-center gap-1.5"
                      >
                        <Megaphone className="h-3.5 w-3.5" /> Anunciar a Todos
                      </button>
                      <button
                        type="button"
                        disabled={savingItemId === item.id}
                        onClick={() => saveCatalogItem(item)}
                        className="rounded-xl alv-glow-btn px-4 py-1.5 text-xs font-extrabold text-white flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {savingItemId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Guardar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BROADCAST MASIVO */}
      {tab === "broadcast" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={sendBroadcast} className="lg:col-span-7 alv-card rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-black text-white">Enviar Notificación Push Masiva</h2>
              <p className="text-xs text-slate-400">
                Llega directamente a la bandeja de notificaciones de los celulares y computadoras suscritos (estilo WhatsApp).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-300">Destinatarios</label>
                <select
                  value={audience}
                  onChange={(e) =>
                    setAudience(e.target.value as "all" | "customers" | "resellers" | "admins")
                  }
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="all">Todos los suscritos ({stats.totalDevices})</option>
                  <option value="customers">Solo Clientes</option>
                  <option value="resellers">Solo Revendedores</option>
                  <option value="admins">Solo Administradores ({stats.adminDevices})</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Vincular a producto (opcional)
                </label>
                <select
                  value={bItemId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setBItemId(id);
                    const found = catalogItems.find((i) => i.id === id);
                    if (found) {
                      setBTitle(`🔥 ${found.name}`);
                      setBBody(
                        found.push_body ||
                          `Disponible ahora en ALV SHOP: ${found.name}. ¡Compra al instante!`
                      );
                    }
                  }}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="">Ninguno (aviso general)</option>
                  {catalogItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} {it.parent_name ? `(${it.parent_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">Título *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="Ej: 🎁 Nueva promo en Free Fire"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">Mensaje *</label>
              <textarea
                rows={3}
                required
                maxLength={320}
                value={bBody}
                onChange={(e) => setBBody(e.target.value)}
                placeholder="Escribe el texto que verán en la notificación..."
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">
                Ruta al tocar la notificación
              </label>
              <input
                type="text"
                value={bUrl}
                onChange={(e) => setBUrl(e.target.value)}
                placeholder="/tienda"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={sendingBroadcast}
              className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {sendingBroadcast ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Enviar Notificación Push Ahora
            </button>
          </form>

          <div className="lg:col-span-5 alv-card rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Historial de Avisos Enviados</h3>
            {broadcastLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Aún no has enviado avisos masivos.</p>
            ) : (
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {broadcastLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black text-white truncate">{log.title}</p>
                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                        {log.audience}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">{log.body}</p>
                    <p className="text-[10px] text-slate-500">
                      Entregados: <strong className="text-emerald-400">{log.sent_count}</strong>/{log.total_devices} ·{" "}
                      {new Date(log.created_at).toLocaleString("es")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
