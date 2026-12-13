"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  KeyRound,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface AdminTicketRow {
  id: string;
  ticket_number: number;
  user_id: string;
  is_guest: boolean;
  guest_email: string | null;
  guest_whatsapp: string | null;
  reason: string;
  status: "open" | "pending_otp" | "closed";
  otp_verified_at: string | null;
  unread_admin: number;
  last_message_at: string;
  profiles?: { full_name: string; email: string };
}

interface ChatMsg {
  id: string;
  sender_kind: "user" | "guest" | "admin" | "system";
  body: string;
  created_at: string;
}

function AdminSupportWhatsAppContent() {
  const searchParams = useSearchParams();
  const initialTicketParam = searchParams.get("ticket") || "";
  const [tickets, setTickets] = useState<AdminTicketRow[]>([]);
  const [activeId, setActiveId] = useState<string>(initialTicketParam);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Protocolo Técnico OTP Anti-Ingeniería Social (Sección 6.4.2)
  const [otpChannel, setOtpChannel] = useState<"email" | "whatsapp">("email");
  const [issuingOtp, setIssuingOtp] = useState(false);
  const [devOtpNotice, setDevOtpNotice] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resettingPwd, setResettingPwd] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadTickets = useCallback(async () => {
    const res = await fetch("/api/support/tickets?admin=1", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      const list: AdminTicketRow[] = d.tickets || [];
      setTickets(list);
      if (!activeId && list.length > 0) setActiveId(list[0].id);
    }
  }, [activeId]);

  const loadMessages = useCallback(async (ticketId: string) => {
    if (!ticketId) return;
    const res = await fetch(`/api/support/tickets/${ticketId}/messages`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setMessages(d.messages || []);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (activeId) {
      setDevOtpNotice(null);
      void loadMessages(activeId);
    }
  }, [activeId, loadMessages]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const adminCh = supabase
      .channel("admin:support", { config: { private: true } })
      .on("broadcast", { event: "message" }, () => {
        void loadTickets();
        if (activeId) void loadMessages(activeId);
      })
      .subscribe();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadTickets();
        if (activeId) void loadMessages(activeId);
      }
    }, 3000);

    const onFocus = () => {
      void loadTickets();
      if (activeId) void loadMessages(activeId);
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(adminCh);
    };
  }, [activeId, loadTickets, loadMessages]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/support/tickets/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft.trim() }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string; message?: ChatMsg };
      if (!res.ok) {
        toast.error(d.error || "No se pudo enviar la respuesta");
        return;
      }
      setDraft("");
      if (d.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === d.message!.id) ? prev : [...prev, d.message!]
        );
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      } else {
        await loadMessages(activeId);
      }
      void loadTickets();
    } catch {
      toast.error("Error de conexión al enviar la respuesta.");
    } finally {
      setSending(false);
    }
  }

  async function issueOtp() {
    if (!activeId) return;
    setIssuingOtp(true);
    setDevOtpNotice(null);
    try {
      const res = await fetch(`/api/support/tickets/${activeId}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: otpChannel }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo emitir el OTP");
      toast.success("Código OTP de 6 dígitos emitido (vigencia 10 min).");
      if (d.deliveryNote) setDevOtpNotice(d.deliveryNote);
      await loadTickets();
      await loadMessages(activeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al emitir OTP");
    } finally {
      setIssuingOtp(false);
    }
  }

  async function assignNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || newPassword.length < 8) {
      toast.error("La nueva contraseña debe tener mínimo 8 caracteres.");
      return;
    }
    setResettingPwd(true);
    try {
      const res = await fetch(`/api/support/tickets/${activeId}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Operación bloqueada: OTP no verificado");
      toast.success("Contraseña restablecida y auditada en private.audit_logs.");
      setNewPassword("");
      await loadTickets();
      await loadMessages(activeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setResettingPwd(false);
    }
  }

  async function toggleCloseTicket(closed: boolean) {
    if (!activeId) return;
    await fetch(`/api/support/tickets/${activeId}/messages`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ closed }),
    });
    await loadTickets();
    await loadMessages(activeId);
  }

  const activeTicket = tickets.find((t) => t.id === activeId) || null;
  const otpIsVerified = Boolean(activeTicket?.otp_verified_at);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black text-white">5.10 Soporte (Estilo WhatsApp Web)</h1>
        <p className="text-xs text-slate-400">
          Canales privados Supabase Realtime · Protocolo obligatorio OTP de 6 dígitos para tickets de &quot;Olvido clave&quot;
        </p>
      </div>

      <div className="alv-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[72vh]">
        {/* Panel Lateral (Lista de Chats Activos) */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0D1117] flex flex-col">
          <div className="p-4 border-b border-slate-800 flex items-center gap-2 text-xs font-black text-white">
            <MessageSquare className="h-4 w-4 text-sky-400" />
            <span>Bandeja de Tickets ({tickets.length})</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70 max-h-[66vh]">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveId(t.id)}
                className={cn(
                  "w-full text-left p-4 hover:bg-[#161E31] transition flex items-start justify-between gap-2",
                  activeId === t.id && "bg-[#161E31] border-l-4 border-[#0066FF]"
                )}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-black text-white truncate">
                    #{t.ticket_number} ·{" "}
                    {t.is_guest
                      ? t.guest_email || t.guest_whatsapp || "Invitado"
                      : t.profiles?.full_name || "Usuario"}
                  </p>
                  <p className="text-[11px] font-semibold text-sky-400 truncate">{t.reason}</p>
                  <p className="text-[10px] text-slate-500">
                    {t.status === "pending_otp"
                      ? "Esperando OTP"
                      : t.status === "closed"
                      ? "Cerrado"
                      : "Activo"}
                  </p>
                </div>
                {t.unread_admin > 0 && (
                  <span className="rounded-full bg-[#0066FF] px-2 py-0.5 text-[10px] font-black text-white">
                    {t.unread_admin}
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* Panel Principal (Chat + Módulo OTP) */}
        <section className="lg:col-span-8 flex flex-col bg-[#090B10]">
          {!activeTicket ? (
            <div className="my-auto p-10 text-center text-xs text-slate-400">
              Selecciona un chat de soporte en el panel izquierdo.
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0D1117] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-white">
                    Ticket #{activeTicket.ticket_number} · {activeTicket.reason}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Contacto:{" "}
                    {activeTicket.is_guest
                      ? `${activeTicket.guest_email || ""} ${activeTicket.guest_whatsapp || ""} (Sin sesión)`
                      : `${activeTicket.profiles?.full_name} (${activeTicket.profiles?.email})`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCloseTicket(activeTicket.status !== "closed")}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {activeTicket.status === "closed" ? "Reabrir Ticket" : "Cerrar Ticket"}
                </button>
              </div>

              {/* Panel Técnico Anti-Ingeniería Social OTP */}
              <div className="mx-4 mt-3 rounded-2xl bg-[#0D1117] border border-amber-500/30 p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4" /> Protocolo OTP de Recuperación de Contraseña
                  </span>
                  {otpIsVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Titularidad OTP Verificada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                      <Lock className="h-3 w-3" /> Bloqueado hasta verificar OTP
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={otpChannel}
                    onChange={(e) => setOtpChannel(e.target.value as "email" | "whatsapp")}
                    className="rounded-lg bg-[#111827] border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    <option value="email">Enviar al Correo Registrado</option>
                    <option value="whatsapp">Enviar al WhatsApp Registrado</option>
                  </select>
                  <button
                    type="button"
                    disabled={issuingOtp}
                    onClick={issueOtp}
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 font-extrabold text-slate-950 disabled:opacity-50"
                  >
                    {issuingOtp ? "Emitiendo..." : "1. Enviar Código OTP (6 dígitos)"}
                  </button>
                </div>

                {devOtpNotice && (
                  <p className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 text-[11px] text-sky-200">
                    {devOtpNotice}
                  </p>
                )}

                <form onSubmit={assignNewPassword} className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    minLength={8}
                    disabled={!otpIsVerified}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={
                      otpIsVerified
                        ? "Escribe la nueva contraseña temporal..."
                        : "Esperando que el cliente valide el código OTP..."
                    }
                    className="flex-1 rounded-lg bg-[#111827] border border-slate-700 px-3 py-1.5 text-white disabled:opacity-40"
                  />
                  <button
                    type="submit"
                    disabled={!otpIsVerified || resettingPwd || newPassword.length < 8}
                    className="inline-flex items-center gap-1 rounded-lg alv-glow-btn px-3.5 py-1.5 font-extrabold text-white disabled:opacity-35"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" /> 2. Asignar Nueva Contraseña
                  </button>
                </form>
              </div>

              {/* Mensajes del Chat */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[45vh]">
                {messages.map((m) => {
                  if (m.sender_kind === "system") {
                    return (
                      <div key={m.id} className="text-center">
                        <span className="inline-block rounded-full bg-slate-800 px-3 py-1 text-[11px] text-sky-200">
                          {m.body}
                        </span>
                      </div>
                    );
                  }
                  const isAdminMsg = m.sender_kind === "admin";
                  return (
                    <div
                      key={m.id}
                      className={cn("flex", isAdminMsg ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[78%] rounded-2xl px-4 py-2.5 text-xs",
                          isAdminMsg
                            ? "bg-[#0066FF] text-white rounded-br-sm"
                            : "bg-[#161E31] border border-slate-700 text-slate-100 rounded-bl-sm"
                        )}
                      >
                        <p className="whitespace-pre-line">{m.body}</p>
                        <p className="text-[9px] opacity-70 text-right mt-1">
                          {new Date(m.created_at).toLocaleTimeString("es", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {activeTicket.status !== "closed" && (
                <form
                  onSubmit={sendReply}
                  className="p-3 border-t border-slate-800 bg-[#0D1117] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Responder al usuario..."
                    className="flex-1 rounded-xl bg-[#090B10] border border-slate-800 px-4 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="rounded-xl alv-glow-btn p-2.5 text-white disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function AdminSupportWhatsAppPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-400">Cargando soporte...</div>}>
      <AdminSupportWhatsAppContent />
    </Suspense>
  );
}
