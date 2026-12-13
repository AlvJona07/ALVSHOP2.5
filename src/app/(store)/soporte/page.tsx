"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { cn } from "@/lib/utils";

interface TicketItem {
  id: string;
  ticket_number: number;
  reason: string;
  status: "open" | "pending_otp" | "closed";
  otp_verified_at: string | null;
  last_message_at: string;
  unread_user: number;
}

interface ChatMessage {
  id: string;
  sender_kind: "user" | "guest" | "admin" | "system";
  body: string;
  created_at: string;
}

function SoporteContent() {
  const searchParams = useSearchParams();
  const initialReason = searchParams.get("motivo") || "";
  const initialTicketId = searchParams.get("ticket") || "";

  const { profile, refreshUserState } = useApp();

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>(initialTicketId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [creatingMode, setCreatingMode] = useState<boolean>(Boolean(initialReason));

  // Formulario nuevo ticket
  const [reason, setReason] = useState(initialReason || "Consulta general");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestWhatsapp, setGuestWhatsapp] = useState("");
  const [firstMessage, setFirstMessage] = useState(
    initialReason === "Olvido clave"
      ? "Hola soporte, olvidé mi contraseña y solicito verificación OTP para restablecerla."
      : ""
  );
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Mensaje en chat activo y OTP
  const [draft, setDraft] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const onTurnstile = useCallback((t: string) => setTurnstileToken(t), []);

  const loadTickets = useCallback(async () => {
    const res = await fetch("/api/support/tickets", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    const list: TicketItem[] = d.tickets || [];
    setTickets(list);
    if (!selectedTicketId && list.length > 0 && !initialReason) {
      setSelectedTicketId(list[0].id);
    }
  }, [selectedTicketId, initialReason]);

  const loadMessages = useCallback(async (ticketId: string) => {
    if (!ticketId) return;
    const res = await fetch(`/api/support/tickets/${ticketId}/messages`, { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setMessages(d.messages || []);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (selectedTicketId) {
      void loadMessages(selectedTicketId);
    }
  }, [selectedTicketId, loadMessages]);

  // Canal privado Realtime con UUID v4 + sincronización automática cada 3s (respaldo 100% confiable)
  useEffect(() => {
    if (!selectedTicketId) return;
    const supabase = getSupabaseBrowserClient();
    const ch = supabase
      .channel(`support:ticket:${selectedTicketId}`, { config: { private: true } })
      .on("broadcast", { event: "message" }, () => {
        void loadMessages(selectedTicketId);
        void loadTickets();
      })
      .subscribe();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadMessages(selectedTicketId);
        void loadTickets();
      }
    }, 3000);

    const onFocus = () => {
      void loadMessages(selectedTicketId);
      void loadTickets();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(ch);
    };
  }, [selectedTicketId, loadMessages, loadTickets]);

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!firstMessage.trim()) {
      toast.error("Escribe el detalle de tu solicitud.");
      return;
    }
    const isLoggedUser = profile && !profile.is_guest;
    if (!isLoggedUser && !guestEmail.trim() && !guestWhatsapp.trim()) {
      toast.error("Ingresa el correo electrónico o WhatsApp registrado en tu cuenta.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reason.trim(),
          message: firstMessage.trim(),
          guestEmail: guestEmail.trim() || null,
          guestWhatsapp: guestWhatsapp.trim() || null,
          turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        ticket_id: string;
        ticket_number: number;
      };
      if (!res.ok) throw new Error(data.error || "No se pudo abrir el ticket. Intenta de nuevo.");

      await refreshUserState();
      await loadTickets();
      setCreatingMode(false);
      setSelectedTicketId(data.ticket_id);
      toast.success(`Ticket #${data.ticket_number} creado. Soporte te atenderá en breve.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al crear ticket");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicketId || !draft.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: ChatMessage;
      };
      if (!res.ok) throw new Error(data.error || "No se pudo enviar el mensaje");
      setDraft("");
      if (data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
        );
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      } else {
        await loadMessages(selectedTicketId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al enviar");
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicketId || otpCode.trim().length !== 6) {
      toast.error("Ingresa el código OTP de 6 dígitos.");
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicketId}/otp`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Código OTP inválido");

      toast.success("¡Identidad verificada! El administrador ya puede asignar tu nueva contraseña.");
      setOtpCode("");
      await loadTickets();
      await loadMessages(selectedTicketId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "OTP incorrecto");
    } finally {
      setVerifyingOtp(false);
    }
  }

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) || null;
  const isLoggedUser = Boolean(profile && !profile.is_guest);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div className="alv-card rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[72vh]">
        {/* Panel Lateral (Lista de Tickets Estilo WhatsApp Web) */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-800 bg-[#0D1117] flex flex-col">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-sky-400" />
              <h1 className="text-sm font-black text-white">Soporte en Vivo</h1>
            </div>
            <button
              type="button"
              onClick={() => setCreatingMode(true)}
              className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Nuevo
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {tickets.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No tienes conversaciones activas. Presiona <strong>+ Nuevo</strong> para iniciar un chat con soporte.
              </div>
            ) : (
              tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setCreatingMode(false);
                    setSelectedTicketId(t.id);
                  }}
                  className={cn(
                    "w-full text-left px-4 py-3.5 hover:bg-[#161E31] transition flex items-start justify-between gap-2",
                    !creatingMode && selectedTicketId === t.id && "bg-[#161E31] border-l-4 border-[#0066FF]"
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white truncate">
                      Ticket #{t.ticket_number} · {t.reason}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Estado:{" "}
                      <span
                        className={cn(
                          "font-bold",
                          t.status === "pending_otp"
                            ? "text-amber-300"
                            : t.status === "open"
                            ? "text-emerald-400"
                            : "text-slate-500"
                        )}
                      >
                        {t.status === "pending_otp"
                          ? "Esperando código OTP"
                          : t.status === "open"
                          ? "Abierto"
                          : "Cerrado"}
                      </span>
                    </p>
                  </div>
                  {t.unread_user > 0 && (
                    <span className="rounded-full bg-[#0066FF] px-2 py-0.5 text-[10px] font-black text-white">
                      {t.unread_user}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Panel Principal: Nuevo Ticket o Conversación estilo WhatsApp */}
        <section className="md:col-span-8 flex flex-col bg-[#090B10]">
          {creatingMode || !activeTicket ? (
            <form onSubmit={handleCreateTicket} className="p-6 sm:p-8 space-y-4 max-w-xl mx-auto w-full my-auto">
              <div className="space-y-1">
                <h2 className="text-lg font-black text-white">
                  {reason === "Olvido clave"
                    ? "Recuperación de Contraseña con Soporte (Protocolo OTP)"
                    : "Abrir Nuevo Ticket de Atención"}
                </h2>
                <p className="text-xs text-slate-400">
                  {isLoggedUser
                    ? "Tu consulta se conectará en tiempo real con un administrador."
                    : "Chat seguro sin sesión iniciada: por seguridad no expone datos previos de la cuenta y exige verificación OTP para cambios de clave."}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">Motivo de la consulta</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                >
                  <option value="Olvido clave">Olvido clave</option>
                  <option value="Consulta de pedido">Consulta de pedido</option>
                  <option value="Recarga de billetera">Recarga de billetera</option>
                  <option value="Garantía Streaming">Garantía Streaming</option>
                  <option value="Consulta general">Consulta general</option>
                </select>
              </div>

              {!isLoggedUser && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-300">
                      Correo registrado en la cuenta *
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300">
                      WhatsApp registrado (con código +)
                    </label>
                    <input
                      type="tel"
                      value={guestWhatsapp}
                      onChange={(e) => setGuestWhatsapp(e.target.value)}
                      placeholder="+584141234567"
                      className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-300">Mensaje *</label>
                <textarea
                  rows={4}
                  required
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="Describe cómo podemos ayudarte..."
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>

              {!isLoggedUser && (
                <TurnstileWidget onToken={onTurnstile} action="guest_support" />
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Iniciar Chat con Soporte
              </button>
            </form>
          ) : (
            <>
              {/* Cabecera del Chat */}
              <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0D1117] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-white">
                    Ticket #{activeTicket.ticket_number} · {activeTicket.reason}
                  </h2>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Canal privado cifrado en tiempo real
                  </p>
                </div>
                {activeTicket.otp_verified_at && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> OTP Verificado
                  </span>
                )}
              </div>

              {/* Banner interactivo de Verificación OTP (Sección 6.4.2) */}
              {activeTicket.status === "pending_otp" && (
                <form
                  onSubmit={handleVerifyOtp}
                  className="mx-4 mt-3 rounded-xl bg-amber-500/10 border border-amber-400/40 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 text-xs text-amber-200">
                    <KeyRound className="h-5 w-5 text-amber-400 shrink-0" />
                    <span>
                      Ingresa el <strong>código OTP de 6 dígitos</strong> enviado a tu correo/WhatsApp registrado (vigencia 10 min, máx. 3 intentos):
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="000000"
                      className="w-28 rounded-lg bg-[#0D1117] border border-amber-400/50 px-3 py-1.5 text-center font-mono text-sm font-bold text-white"
                    />
                    <button
                      type="submit"
                      disabled={verifyingOtp || otpCode.length !== 6}
                      className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-black text-slate-950 disabled:opacity-50"
                    >
                      {verifyingOtp ? "..." : "Verificar OTP"}
                    </button>
                  </div>
                </form>
              )}

              {/* Mensajes */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 max-h-[55vh]">
                {messages.map((m) => {
                  if (m.sender_kind === "system") {
                    return (
                      <div key={m.id} className="text-center">
                        <span className="inline-block rounded-full bg-slate-800/90 border border-slate-700 px-3 py-1 text-[11px] text-sky-200">
                          {m.body}
                        </span>
                      </div>
                    );
                  }
                  const mine = m.sender_kind === "user" || m.sender_kind === "guest";
                  return (
                    <div
                      key={m.id}
                      className={cn("flex", mine ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-4 py-2.5 text-xs space-y-1 shadow",
                          mine
                            ? "bg-[#0066FF] text-white rounded-br-sm"
                            : "bg-[#161E31] border border-slate-700 text-slate-100 rounded-bl-sm"
                        )}
                      >
                        <p className="whitespace-pre-line leading-relaxed">{m.body}</p>
                        <p
                          className={cn(
                            "text-[9px] text-right",
                            mine ? "text-blue-200" : "text-slate-400"
                          )}
                        >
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

              {/* Caja de envío */}
              {activeTicket.status !== "closed" ? (
                <form
                  onSubmit={handleSendMessage}
                  className="p-3.5 border-t border-slate-800 bg-[#0D1117] flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={2000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Escribe un mensaje..."
                    className="flex-1 rounded-xl bg-[#090B10] border border-slate-800 px-4 py-2.5 text-xs text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !draft.trim()}
                    className="rounded-xl alv-glow-btn p-2.5 text-white disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <div className="p-3 text-center text-xs text-slate-500 border-t border-slate-800">
                  Este ticket ha sido cerrado. Abre uno nuevo si necesitas asistencia adicional.
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function SoportePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-400">Cargando soporte...</div>}>
      <SoporteContent />
    </Suspense>
  );
}
