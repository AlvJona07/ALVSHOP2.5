"use client";

import React, { useEffect, useState } from "react";
import { Image as ImageIcon, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { useApp, type BrandingState } from "@/components/providers/AppProvider";
import { ImageInput } from "@/components/ui/ImageInput";
import { FontPicker } from "@/components/ui/FontPicker";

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
      toast.success("Identidad visual, logo y favicon actualizados en toda la plataforma.");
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
          5.8 Branding, Logo, Favicon y Apariencia
        </h1>
        <p className="text-xs text-slate-400">
          Personalización en vivo de logo, favicon, colores, Hero principal y textos opcionales de la tienda
        </p>
      </div>

      <form onSubmit={handleSaveBranding} className="alv-card rounded-2xl p-6 space-y-6">
        {/* Logo y Favicon de la Página */}
        <div className="space-y-4 rounded-2xl bg-[#0D1117] border border-sky-500/25 p-4">
          <div>
            <h2 className="text-sm font-black text-white">
              Logo y Favicon de la Plataforma
            </h2>
            <p className="text-xs text-slate-400">
              Sube la foto o logo principal (aparece en la barra superior y panel) y el favicon (icono de la pestaña del navegador).
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ImageInput
              label="Foto / Logo de la Página (PNG, JPG, SVG o URL)"
              bucket="public"
              folder="branding"
              value={form.logo_url || ""}
              onChange={(url) => setForm({ ...form, logo_url: url || null })}
            />
            <ImageInput
              label="Favicon de la Pestaña (PNG, JPG, SVG o URL)"
              bucket="public"
              folder="branding"
              value={form.favicon_url || ""}
              onChange={(url) => setForm({ ...form, favicon_url: url || null })}
            />
          </div>
        </div>

        {/* Visibilidad opcional de textos del Hero */}
        <div className="rounded-2xl bg-[#0D1117] border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-black text-white">
              Textos Opcionales del Hero (Home)
            </h2>
            <p className="text-xs text-slate-400">
              Activa o desactiva al público la insignia superior («Edición Especial Cyber-Christmas...») y los 3 distintivos inferiores (Binance Pay, Streaming, Revendedores).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 shrink-0 text-xs font-bold">
            <label className="flex items-center gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(form.show_hero_badge)}
                onChange={(e) => setForm({ ...form, show_hero_badge: e.target.checked })}
              />
              <span>Mostrar insignia superior</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(form.show_hero_highlights)}
                onChange={(e) => setForm({ ...form, show_hero_highlights: e.target.checked })}
              />
              <span>Mostrar 3 distintivos inferiores</span>
            </label>
          </div>
        </div>

        {/* Tipografías de la Tienda (Con Vista Previa Interactiva) */}
        <div className="space-y-4 rounded-2xl bg-[#0D1117] border border-sky-500/25 p-4">
          <div>
            <h2 className="text-sm font-black text-white">
              Tipografías de la Plataforma (Títulos, Textos, Botones y Catálogo)
            </h2>
            <p className="text-xs text-slate-400">
              Haz clic en cada selector para ver ejemplos reales de cómo se verá cada fuente antes de aplicarla.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FontPicker
              label="Tipografía de Títulos y Hero"
              value={form.font_headings || "Inter"}
              onChange={(font) => setForm({ ...form, font_headings: font })}
              previewText={`${form.store_name || "ALV SHOP"} · Recargas Instantáneas`}
            />
            <FontPicker
              label="Tipografía de Textos Generales"
              value={form.font_body || "Inter"}
              onChange={(font) => setForm({ ...form, font_body: font })}
              previewText="Entrega digital inmediata y pagos verificados 24/7."
            />
            <FontPicker
              label="Tipografía de Botones"
              value={form.font_buttons || "Inter"}
              onChange={(font) => setForm({ ...form, font_buttons: font })}
              previewText="Comprar Ahora · Recargar Saldo · Ir a la Tienda"
            />
            <FontPicker
              label="Tipografía de Letras del Catálogo"
              value={form.font_catalog || "Inter"}
              onChange={(font) => setForm({ ...form, font_catalog: font })}
              previewText="Free Fire · 310 + 31 Diamantes · Desde $1.00 USDT"
            />
          </div>
        </div>

        {/* Mensaje de Regalo por Defecto (Pases, Cajas y Fragmentos) */}
        <div className="space-y-3 rounded-2xl bg-[#0D1117] border border-amber-500/25 p-4">
          <div>
            <h2 className="text-sm font-black text-white">
              Mensaje de Regalo por Defecto (Pases, Cajas y Fragmentos)
            </h2>
            <p className="text-xs text-slate-400">
              Mensaje que se enviará automáticamente en los regalos de Free Fire. Puedes permitir o bloquear que revendedores y clientes personalicen su propio mensaje.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="text-xs font-semibold text-slate-300">
                Mensaje predeterminado del Admin (máx. 88 caracteres)
              </label>
              <input
                type="text"
                maxLength={88}
                value={form.default_gift_message || ""}
                onChange={(e) =>
                  setForm({ ...form, default_gift_message: e.target.value.slice(0, 88) })
                }
                placeholder="Ej. Gracias por comprar en ALV SHOP"
                className="mt-1 w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={form.allow_reseller_gift_message !== false}
                onChange={(e) =>
                  setForm({ ...form, allow_reseller_gift_message: e.target.checked })
                }
                className="h-4 w-4 accent-[#0066FF]"
              />
              <span>Permitir que revendedores y clientes personalicen el mensaje de regalo</span>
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
