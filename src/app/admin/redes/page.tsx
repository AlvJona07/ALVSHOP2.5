"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Eye, MessageCircle, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ImageInput } from "@/components/ui/ImageInput";
import { Modal } from "@/components/ui/Modal";
import { useApp, type StoreAnnouncementInfo } from "@/components/providers/AppProvider";
import { WhatsAppChannelModal } from "@/components/store/StoreAnnouncementModal";

interface SocialRow {
  id: string;
  label: string;
  icon_url: string | null;
  url: string;
  sort_order: number;
  is_active: boolean;
}

export default function AdminSocialLinksPage() {
  const { refreshGlobalConfig } = useApp();
  const [links, setLinks] = useState<SocialRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [url, setUrl] = useState("");
  const [sortOrder, setSortOrder] = useState("0");

  // Modal de Bienvenida al Canal de WhatsApp (personalizable desde 5.12 Redes)
  const [waId, setWaId] = useState<string | null>(null);
  const [waActive, setWaActive] = useState(false);
  const [waTitle, setWaTitle] = useState("¡ÚNETE A NUESTRO CANAL DE WHATSAPP! 📢");
  const [waMessage, setWaMessage] = useState(
    "Entérate antes que nadie de ofertas relámpago, reposición de stock, avisos de mantenimiento y sorteos exclusivos de AlvShop. ¡La comunidad más activa! ⚡"
  );
  const [waUrl, setWaUrl] = useState("");
  const [waPrimaryText, setWaPrimaryText] = useState("UNIRME AL CANAL DE WHATSAPP →");
  const [waSecondaryText, setWaSecondaryText] = useState("Seguir en la tienda / Ver productos");
  const [savingWa, setSavingWa] = useState(false);
  const [previewWa, setPreviewWa] = useState(false);

  const loadLinks = useCallback(async () => {
    const [socRes, annRes] = await Promise.all([
      fetch("/api/admin/social", { cache: "no-store" }),
      fetch("/api/admin/announcements", { cache: "no-store" }),
    ]);
    if (socRes.ok) {
      const d = await socRes.json();
      setLinks(d.links || []);
    }
    if (annRes.ok) {
      const d = await annRes.json();
      const wa = (d.announcements || []).find(
        (a: StoreAnnouncementInfo) => a.kind === "whatsapp_channel"
      );
      if (wa) {
        setWaId(wa.id);
        setWaActive(Boolean(wa.is_active));
        setWaTitle(wa.title || "");
        setWaMessage(wa.message || "");
        setWaUrl(wa.cta_primary_url || "");
        setWaPrimaryText(wa.cta_primary_text || "UNIRME AL CANAL DE WHATSAPP →");
        setWaSecondaryText(wa.cta_secondary_text || "Seguir en la tienda / Ver productos");
      }
    }
  }, []);

  async function saveWaChannelModal(e: React.FormEvent) {
    e.preventDefault();
    if (waUrl.trim() && !/^https?:\/\//i.test(waUrl.trim())) {
      toast.error("El enlace del canal debe iniciar con https://");
      return;
    }
    setSavingWa(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: waId || undefined,
          kind: "whatsapp_channel",
          target_scope: "home",
          target_label: "Página Principal (Bienvenida Canal WhatsApp)",
          is_active: waActive,
          pause_purchases: false,
          title: waTitle.trim(),
          message: waMessage.trim(),
          cta_primary_text: waPrimaryText.trim() || "UNIRME AL CANAL DE WHATSAPP →",
          cta_primary_url: waUrl.trim() || null,
          cta_secondary_text: waSecondaryText.trim() || "Seguir en la tienda / Ver productos",
          icon_type: "whatsapp",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar el modal de WhatsApp");
      if (d.announcement?.id) setWaId(d.announcement.id);
      await refreshGlobalConfig();
      toast.success("Modal de bienvenida al Canal de WhatsApp guardado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingWa(false);
    }
  }

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!/^https?:\/\//i.test(url.trim())) {
      toast.error("La URL de destino debe iniciar con https://");
      return;
    }
    const res = await fetch("/api/admin/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: label.trim(),
        icon_url: iconUrl || null,
        url: url.trim(),
        sort_order: Number(sortOrder) || 0,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo guardar");
      return;
    }
    toast.success("Red social oficial agregada.");
    setModalOpen(false);
    setLabel("");
    setIconUrl("");
    setUrl("");
    await loadLinks();
    await refreshGlobalConfig();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/admin/social?id=${id}`, { method: "DELETE" });
    await loadLinks();
    await refreshGlobalConfig();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">5.12 Redes Sociales Oficiales</h1>
          <p className="text-xs text-slate-400">
            Accesos directos visibles en el Pie de Página y secciones de contacto
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" /> Agregar Red Social
        </button>
      </div>

      {/* Modal de Bienvenida al Canal de WhatsApp */}
      <form
        onSubmit={saveWaChannelModal}
        className="alv-card rounded-2xl p-6 border border-emerald-500/35 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <MessageCircle className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">
                Modal de Bienvenida · Canal Oficial de WhatsApp
              </h2>
              <p className="text-[11px] text-slate-400">
                Aparece 1 vez por visita al entrar a la página principal (no se encima con avisos de mantenimiento).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                waActive
                  ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                  : "bg-slate-900 border-slate-700 text-slate-400"
              }`}
            >
              <input
                type="checkbox"
                checked={waActive}
                onChange={(e) => setWaActive(e.target.checked)}
                className="accent-emerald-500"
              />
              {waActive ? "ACTIVO en Inicio" : "INACTIVO"}
            </label>
            <button
              type="button"
              onClick={() => setPreviewWa(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200"
            >
              <Eye className="h-3.5 w-3.5" /> Vista previa
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-300">Título del Modal</label>
            <input
              type="text"
              required
              value={waTitle}
              onChange={(e) => setWaTitle(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-300">
              Enlace directo del Canal de WhatsApp
            </label>
            <input
              type="url"
              value={waUrl}
              onChange={(e) => setWaUrl(e.target.value)}
              placeholder="https://whatsapp.com/channel/..."
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-300">Mensaje personalizado</label>
          <textarea
            rows={2}
            required
            value={waMessage}
            onChange={(e) => setWaMessage(e.target.value)}
            className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-300">Texto del botón principal</label>
            <input
              type="text"
              value={waPrimaryText}
              onChange={(e) => setWaPrimaryText(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-300">Texto del botón secundario</label>
            <input
              type="text"
              value={waSecondaryText}
              onChange={(e) => setWaSecondaryText(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingWa}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-xs font-black text-slate-950 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingWa ? "Guardando..." : "Guardar Modal Canal WhatsApp"}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {links.map((s) => (
          <div key={s.id} className="alv-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {s.icon_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.icon_url} alt={s.label} className="h-8 w-8 rounded-lg object-contain" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-black text-white">{s.label}</p>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-sky-400 hover:underline flex items-center gap-1 truncate"
                >
                  {s.url} <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(s.id)}
              className="p-2 rounded-lg bg-rose-950/60 text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Agregar Red Social Oficial">
        <form onSubmit={handleSave} className="space-y-4">
          <input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nombre (ej: Instagram, Telegram, TikTok)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs text-white"
          />
          <ImageInput
            label="Icono / Imagen (PNG, JPG, SVG o URL)"
            bucket="public"
            folder="social"
            value={iconUrl}
            onChange={setIconUrl}
          />
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://instagram.com/alvshop"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs text-white"
          />
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            placeholder="Orden (0, 1, 2...)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2 text-xs text-white"
          />
          <button type="submit" className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white">
            Guardar Red Social
          </button>
        </form>
      </Modal>

      <WhatsAppChannelModal
        announcement={
          previewWa
            ? {
                id: waId || "preview",
                kind: "whatsapp_channel",
                target_scope: "home",
                target_label: "Inicio",
                is_active: true,
                pause_purchases: false,
                title: waTitle,
                subtitle: null,
                message: waMessage,
                active_services_note: null,
                cta_primary_text: waPrimaryText,
                cta_primary_url: waUrl || null,
                cta_secondary_text: waSecondaryText,
                whatsapp_url: null,
                icon_type: "whatsapp",
                sort_order: 0,
              }
            : null
        }
        onClose={() => setPreviewWa(false)}
      />
    </div>
  );
}
