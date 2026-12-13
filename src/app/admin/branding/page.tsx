"use client";

import React, { useEffect, useState } from "react";
import { Image as ImageIcon, Loader2, Save, Snowflake } from "lucide-react";
import { toast } from "sonner";
import { useApp, type BrandingState } from "@/components/providers/AppProvider";
import { ImageInput } from "@/components/ui/ImageInput";

interface QuickCatalogPhoto {
  id: string;
  name: string;
  level: string;
  image_url: string | null;
}

export default function AdminBrandingPage() {
  const { branding, refreshGlobalConfig } = useApp();
  const [form, setForm] = useState<BrandingState>(branding);
  const [saving, setSaving] = useState(false);
  const [catalogItems, setCatalogItems] = useState<QuickCatalogPhoto[]>([]);

  useEffect(() => {
    setForm(branding);
  }, [branding]);

  useEffect(() => {
    fetch("/api/admin/catalog", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setCatalogItems(d.items || []))
      .catch(() => {});
  }, []);

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar Branding");
      await refreshGlobalConfig();
      toast.success("Identidad visual y Modo Navideño actualizados en toda la plataforma.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function quickUpdateItemImage(itemId: string, newUrl: string) {
    const res = await fetch("/api/admin/branding", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, imageUrl: newUrl || null }),
    });
    if (res.ok) {
      setCatalogItems((prev) =>
        prev.map((x) => (x.id === itemId ? { ...x, image_url: newUrl || null } : x))
      );
      toast.success("Fotografía del catálogo actualizada.");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">
          5.8 Branding, Apariencia y Modo Navideño
        </h1>
        <p className="text-xs text-slate-400">
          Personalización en vivo de colores, Hero principal, interruptor Cyber-Christmas y atajo de fotos del catálogo
        </p>
      </div>

      <form onSubmit={handleSaveBranding} className="alv-card rounded-2xl p-6 space-y-6">
        {/* Control de Temática Navideña */}
        <div className="rounded-2xl bg-[#0D1117] border border-sky-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Snowflake className="h-7 w-7 text-sky-300 shrink-0" />
            <div>
              <h2 className="text-sm font-black text-white">
                Modo Navideño (Cyber-Christmas Edition)
              </h2>
              <p className="text-xs text-slate-400">
                Activa o desactiva la nieve sutil en pantalla y los bordes/destellos azul hielo en toda la tienda
              </p>
            </div>
          </div>
          <div className="flex items-center gap-5 shrink-0 text-xs font-bold">
            <label className="flex items-center gap-2 cursor-pointer text-sky-200">
              <input
                type="checkbox"
                checked={form.christmas_mode}
                onChange={(e) => setForm({ ...form, christmas_mode: e.target.checked })}
              />
              <span>Modo Navideño</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={form.snow_enabled}
                onChange={(e) => setForm({ ...form, snow_enabled: e.target.checked })}
              />
              <span>Efecto Nieve</span>
            </label>
          </div>
        </div>

        {/* Marca y Colores */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-300">Nombre de la Tienda</label>
            <input
              type="text"
              value={form.store_name}
              onChange={(e) => setForm({ ...form, store_name: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Azul Primario (Botones)</label>
            <div className="mt-1 flex gap-2">
              <input
                type="color"
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="h-9 w-12 rounded bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Azul Ciber / Acento</label>
            <div className="mt-1 flex gap-2">
              <input
                type="color"
                value={form.accent_color}
                onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                className="h-9 w-12 rounded bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={form.accent_color}
                onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>
        </div>

        {/* Sección Hero del Home */}
        <div className="space-y-4 pt-2 border-t border-slate-800">
          <h3 className="text-xs font-black uppercase tracking-wider text-sky-400">
            Banner Principal (Hero del Home)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300">Título Principal</label>
              <input
                type="text"
                value={form.hero_title}
                onChange={(e) => setForm({ ...form, hero_title: e.target.value })}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Subtítulo</label>
              <input
                type="text"
                value={form.hero_subtitle}
                onChange={(e) => setForm({ ...form, hero_subtitle: e.target.value })}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Texto del Botón CTA</label>
              <input
                type="text"
                value={form.hero_cta_text}
                onChange={(e) => setForm({ ...form, hero_cta_text: e.target.value })}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Enlace de destino CTA</label>
              <input
                type="text"
                value={form.hero_cta_url}
                onChange={(e) => setForm({ ...form, hero_cta_url: e.target.value })}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <ImageInput
            label="Imagen / Banner de Fondo del Hero (PNG, JPG, SVG o URL)"
            bucket="public"
            folder="branding"
            value={form.hero_media_url || ""}
            onChange={(url) => setForm({ ...form, hero_media_url: url || null })}
          />
        </div>

        {/* WhatsApp Flotante y Pie de Página */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
          <div>
            <label className="text-xs font-semibold text-slate-300">
              Número WhatsApp Oficial (con código país, ej: 584141234567)
            </label>
            <input
              type="text"
              value={form.whatsapp_number}
              onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Descripción del Footer</label>
            <input
              type="text"
              value={form.footer_description}
              onChange={(e) => setForm({ ...form, footer_description: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-amber-300">
          <input
            type="checkbox"
            checked={form.maintenance_mode}
            onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })}
          />
          <span>Activar Modo Mantenimiento (solo Admins ven la tienda)</span>
        </label>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl alv-glow-btn px-6 py-3 text-xs font-extrabold text-white disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar Configuración de Branding
        </button>
      </form>

      {/* Atajo Rápido para actualizar fotografías del Catálogo */}
      <section className="alv-card rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-sky-400 flex items-center gap-2">
          <ImageIcon className="h-4 w-4" /> Atajo Rápido · Actualizar Imágenes del Catálogo
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {catalogItems.map((item) => (
            <div key={item.id} className="rounded-xl bg-[#0D1117] border border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-bold text-white">
                {item.name} <span className="text-slate-500">({item.level})</span>
              </p>
              <ImageInput
                label="Imagen"
                bucket="public"
                folder="catalog"
                value={item.image_url || ""}
                onChange={(url) => quickUpdateItemImage(item.id, url)}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
