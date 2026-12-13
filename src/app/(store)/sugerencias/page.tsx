"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquareHeart, Send } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function SugerenciasPage() {
  const router = useRouter();
  const { profile } = useApp();
  const [topic, setTopic] = useState("Nuevo juego o servicio");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isLogged = Boolean(profile && !profile.is_guest);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    if (!isLogged && !email.trim()) {
      toast.error("Indica un correo de contacto.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: `Sugerencia: ${topic}`,
          message: message.trim(),
          guestEmail: email.trim() || null,
          turnstileToken: "dev-fallback-token",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo enviar la sugerencia");

      toast.success("¡Gracias! Tu sugerencia fue recibida en la bandeja administrativa.");
      router.push(`/soporte?ticket=${data.ticket_id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al enviar");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="text-center space-y-2">
        <MessageSquareHeart className="h-10 w-10 text-sky-400 mx-auto" />
        <h1 className="text-2xl sm:text-3xl font-black text-white">Buzón de Sugerencias</h1>
        <p className="text-xs text-slate-400">
          ¿Qué nuevo videojuego, plataforma de streaming o función te gustaría ver en ALV SHOP?
        </p>
      </div>

      <form onSubmit={handleSubmit} className="alv-card rounded-2xl p-6 space-y-4">
        <div>
          <label className="text-xs font-semibold text-slate-300">Categoría de tu idea</label>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white"
          >
            <option value="Nuevo juego o servicio">Nuevo juego o servicio de streaming</option>
            <option value="Método de pago">Nuevo método de pago o moneda</option>
            <option value="Mejora de comunidad">Mejora en la Comunidad / Feed</option>
            <option value="Experiencia de la tienda">Experiencia general de la tienda</option>
          </select>
        </div>

        {!isLogged && (
          <div>
            <label className="text-xs font-semibold text-slate-300">Correo de contacto *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-slate-300">Detalle de tu sugerencia *</label>
          <textarea
            rows={5}
            required
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Cuéntanos tu propuesta..."
            className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Enviar Sugerencia
        </button>
      </form>
    </div>
  );
}
