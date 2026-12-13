"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ImageInput } from "@/components/ui/ImageInput";
import { Modal } from "@/components/ui/Modal";
import { useApp } from "@/components/providers/AppProvider";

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

  const loadLinks = useCallback(async () => {
    const res = await fetch("/api/admin/social", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setLinks(d.links || []);
    }
  }, []);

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
    </div>
  );
}
