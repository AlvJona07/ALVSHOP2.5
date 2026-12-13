"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Loader2,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import Link from "next/link";

interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  read_at: string | null;
  created_at: string;
}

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

export default function NotificacionesPage() {
  const { profile, refreshUserState } = useApp();
  const [deviceState, setDeviceState] = useState<
    "unsupported" | "default" | "granted" | "denied" | "muted"
  >("default");
  const [subscribing, setSubscribing] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const checkPushStatus = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setDeviceState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setDeviceState("denied");
      return;
    }
    if (Notification.permission === "granted") {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setDeviceState(sub ? "granted" : "muted");
      return;
    }
    setDeviceState("default");
  }, []);

  const loadInbox = useCallback(async () => {
    if (!profile || profile.is_guest) return;
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setNotifications(d.notifications || []);
  }, [profile]);

  useEffect(() => {
    void checkPushStatus();
    void loadInbox();
  }, [checkPushStatus, loadInbox]);

  async function enablePushNotifications() {
    if (!profile) {
      toast.error("Inicia sesión para vincular alertas Push a tu cuenta.");
      return;
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      toast.error("Tu navegador actual no soporta Web Push.");
      return;
    }

    setSubscribing(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setDeviceState(permission === "denied" ? "denied" : "default");
        toast.error("Permiso de notificaciones bloqueado o cancelado en el navegador.");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) throw new Error("Llave pública VAPID no configurada");

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("No se pudo guardar la suscripción en el servidor");

      setDeviceState("granted");
      toast.success("¡Notificaciones Push nativas activadas en este dispositivo!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al activar notificaciones");
    } finally {
      setSubscribing(false);
    }
  }

  async function sendTestPush() {
    setTestingPush(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const d = (await res.json().catch(() => ({}))) as { error?: string; sent?: number };
      if (!res.ok) throw new Error(d.error || "No se pudo enviar la notificación de prueba");
      toast.success("Notificación de prueba enviada. Revisa la bandeja de tu dispositivo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error enviando prueba");
    } finally {
      setTestingPush(false);
    }
  }

  async function muteDevice() {
    setSubscribing(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setDeviceState("muted");
      toast.info("Notificaciones Push silenciadas en este dispositivo.");
    } finally {
      setSubscribing(false);
    }
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    await loadInbox();
    await refreshUserState();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-8">
      {/* 3.1 Módulo Independiente de Configuración de Notificaciones Push */}
      <section className="alv-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#0066FF]/20 border border-sky-400/40 flex items-center justify-center">
              <Smartphone className="h-6 w-6 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl font-black text-white">Notificaciones Push Nativas</h1>
              <p className="text-xs text-slate-400">
                Recibe avisos instantáneos en la bandeja de tu móvil o escritorio (estilo WhatsApp)
              </p>
            </div>
          </div>

          {/* Estado Visual del Dispositivo */}
          <div>
            {deviceState === "granted" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-3 py-1 text-xs font-bold text-emerald-300">
                <BellRing className="h-3.5 w-3.5" /> Activadas
              </span>
            )}
            {deviceState === "denied" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/40 px-3 py-1 text-xs font-bold text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" /> Bloqueadas por el navegador
              </span>
            )}
            {(deviceState === "muted" || deviceState === "default") && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 px-3 py-1 text-xs font-bold text-amber-300">
                <BellOff className="h-3.5 w-3.5" /> Silenciadas / Sin activar
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-4 text-xs text-slate-300 space-y-2 leading-relaxed">
          <p>
            <strong>¿Qué alertas recibirás?</strong> Confirmaciones automáticas de pagos Binance Pay, acreditaciones de saldo en tu billetera, despachos de pedidos y respuestas de soporte.
          </p>
          {deviceState === "denied" && (
            <p className="text-rose-300">
              Tu navegador tiene bloqueado el permiso. Haz clic en el icono del candado junto a la barra de direcciones, cambia <strong>Notificaciones → Permitir</strong> y vuelve a presionar el botón.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {deviceState !== "granted" ? (
            <button
              type="button"
              disabled={subscribing || deviceState === "unsupported"}
              onClick={enablePushNotifications}
              className="rounded-xl alv-glow-btn px-6 py-3 text-xs font-extrabold text-white disabled:opacity-50 flex items-center gap-2"
            >
              {subscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
              Activar Notificaciones en este Dispositivo
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={testingPush}
                onClick={sendTestPush}
                className="rounded-xl alv-glow-btn px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-50 flex items-center gap-2"
              >
                {testingPush ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BellRing className="h-4 w-4" />
                )}
                Probar Notificación (Estilo WhatsApp)
              </button>
              <button
                type="button"
                disabled={subscribing}
                onClick={muteDevice}
                className="rounded-xl border border-slate-700 hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-300 flex items-center gap-2"
              >
                <BellOff className="h-4 w-4" /> Silenciar este Dispositivo
              </button>
            </>
          )}
        </div>
      </section>

      {/* Bandeja de Notificaciones Recientes */}
      {profile && !profile.is_guest && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-sky-400" /> Bandeja de Alertas ({notifications.length})
            </h2>
            {notifications.some((n) => !n.read_at) && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:text-sky-300"
              >
                <CheckCheck className="h-4 w-4" /> Marcar todas como leídas
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-[#0D1117] border border-slate-800 p-8 text-center text-xs text-slate-400">
              No tienes alertas recientes.
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
                    n.read_at
                      ? "bg-[#0D1117]/60 border-slate-800/80"
                      : "bg-[#111827] border-sky-500/40"
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-white">{n.title}</p>
                    <p className="text-xs text-slate-300">{n.body}</p>
                    <p className="text-[10px] text-slate-500">
                      {new Date(n.created_at).toLocaleString("es")}
                    </p>
                  </div>
                  {n.url && (
                    <Link
                      href={n.url}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-sky-300 shrink-0"
                    >
                      Ver
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
