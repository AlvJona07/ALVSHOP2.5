"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Diamond,
  Eye,
  Flame,
  Gift,
  Loader2,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { useApp, type StoreAnnouncementInfo } from "@/components/providers/AppProvider";
import {
  MaintenanceAlertModal,
  WhatsAppChannelModal,
} from "@/components/store/StoreAnnouncementModal";

interface CatalogCategoryOption {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  level: string;
}

const STATIC_SCOPES = [
  { value: "ff_gifts", label: "Free Fire > Pases, Cajas y Fragmentos" },
  { value: "diamonds", label: "Free Fire > Diamantes por ID" },
  { value: "likes", label: "Likes Free Fire > Todos los paquetes" },
  { value: "home", label: "Inicio (Página Principal)" },
];

export default function AdminAnnouncementsPage() {
  const { refreshGlobalConfig } = useApp();
  const [items, setItems] = useState<StoreAnnouncementInfo[]>([]);
  const [categories, setCategories] = useState<CatalogCategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal de creación/edición
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<"maintenance" | "whatsapp_channel">("maintenance");
  const [targetScope, setTargetScope] = useState("ff_gifts");
  const [targetLabel, setTargetLabel] = useState("Free Fire > Pases, Cajas y Fragmentos");
  const [isActive, setIsActive] = useState(false);
  const [pausePurchases, setPausePurchases] = useState(true);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [message, setMessage] = useState("");
  const [activeServicesNote, setActiveServicesNote] = useState("");
  const [ctaPrimaryText, setCtaPrimaryText] = useState("ENTENDIDO / SEGUIR EN LA TIENDA");
  const [ctaPrimaryUrl, setCtaPrimaryUrl] = useState("");
  const [ctaSecondaryText, setCtaSecondaryText] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [iconType, setIconType] = useState<"warning" | "diamond" | "gift" | "flame" | "whatsapp">(
    "warning"
  );

  // Previsualización en vivo
  const [previewItem, setPreviewItem] = useState<StoreAnnouncementInfo | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/announcements", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setItems(d.announcements || []);
        setCategories(d.categories || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const scopeOptions = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const catOpts = categories.map((c) => {
      const parent = c.parent_id ? byId.get(c.parent_id) : null;
      return {
        value: `category:${c.id}`,
        label: parent ? `${parent.name} > ${c.name}` : `Categoría: ${c.name}`,
      };
    });
    return [...STATIC_SCOPES, ...catOpts];
  }, [categories]);

  function openCreate() {
    setEditingId(null);
    setKind("maintenance");
    setTargetScope("ff_gifts");
    setTargetLabel("Free Fire > Pases, Cajas y Fragmentos");
    setIsActive(false);
    setPausePurchases(true);
    setTitle("AVISO DE MANTENIMIENTO");
    setSubtitle("Servicio Temporalmente Suspendido");
    setMessage(
      "Este proveedor se encuentra en mantenimiento temporal. Estamos trabajando para reanudarlo pronto. 🛠️"
    );
    setActiveServicesNote("💎 Los demás servicios de la tienda siguen activos con normalidad.");
    setCtaPrimaryText("ENTENDIDO / SEGUIR EN LA TIENDA");
    setCtaPrimaryUrl("");
    setCtaSecondaryText("");
    setWhatsappUrl("");
    setIconType("warning");
    setEditorOpen(true);
  }

  function openEdit(item: StoreAnnouncementInfo) {
    setEditingId(item.id);
    setKind(item.kind);
    setTargetScope(item.target_scope);
    setTargetLabel(item.target_label);
    setIsActive(item.is_active);
    setPausePurchases(item.pause_purchases);
    setTitle(item.title);
    setSubtitle(item.subtitle || "");
    setMessage(item.message);
    setActiveServicesNote(item.active_services_note || "");
    setCtaPrimaryText(item.cta_primary_text);
    setCtaPrimaryUrl(item.cta_primary_url || "");
    setCtaSecondaryText(item.cta_secondary_text || "");
    setWhatsappUrl(item.whatsapp_url || "");
    setIconType(item.icon_type);
    setEditorOpen(true);
  }

  async function quickPatch(
    item: StoreAnnouncementInfo,
    patch: { is_active?: boolean; pause_purchases?: boolean }
  ) {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, ...patch }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo actualizar");
      setItems((prev) => prev.map((x) => (x.id === item.id ? d.announcement : x)));
      await refreshGlobalConfig();
      if (typeof patch.is_active === "boolean") {
        toast.success(
          patch.is_active
            ? `Aviso ACTIVADO en ${item.target_label}.`
            : `Aviso DESACTIVADO (${item.target_label}).`
        );
      } else {
        toast.success("Opción de pausa de compras actualizada.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          kind,
          target_scope: kind === "whatsapp_channel" ? "home" : targetScope,
          target_label:
            kind === "whatsapp_channel"
              ? "Página Principal (Bienvenida Canal WhatsApp)"
              : targetLabel,
          is_active: isActive,
          pause_purchases: kind === "whatsapp_channel" ? false : pausePurchases,
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          message: message.trim(),
          active_services_note: activeServicesNote.trim() || null,
          cta_primary_text: ctaPrimaryText.trim() || "ENTENDIDO / SEGUIR EN LA TIENDA",
          cta_primary_url: ctaPrimaryUrl.trim() || null,
          cta_secondary_text: ctaSecondaryText.trim() || null,
          whatsapp_url: whatsappUrl.trim() || null,
          icon_type: kind === "whatsapp_channel" ? "whatsapp" : iconType,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo guardar");
      toast.success("Aviso guardado correctamente.");
      setEditorOpen(false);
      await loadAll();
      await refreshGlobalConfig();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: StoreAnnouncementInfo) {
    if (!window.confirm(`¿Eliminar el aviso "${item.title}"?`)) return;
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/announcements?id=${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("No se pudo eliminar");
      toast.success("Aviso eliminado.");
      await loadAll();
      await refreshGlobalConfig();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusyId(null);
    }
  }

  function renderCardIcon(item: StoreAnnouncementInfo) {
    if (item.kind === "whatsapp_channel") {
      return (
        <div className="h-11 w-11 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
          <MessageCircle className="h-5 w-5 text-emerald-400" />
        </div>
      );
    }
    switch (item.icon_type) {
      case "diamond":
        return (
          <div className="h-11 w-11 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
            <Diamond className="h-5 w-5 text-sky-400" />
          </div>
        );
      case "gift":
        return (
          <div className="h-11 w-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Gift className="h-5 w-5 text-amber-400" />
          </div>
        );
      case "flame":
        return (
          <div className="h-11 w-11 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5 text-rose-400" />
          </div>
        );
      default:
        return (
          <div className="h-11 w-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
          </div>
        );
    }
  }

  const waWelcome = items.find((i) => i.kind === "whatsapp_channel") || null;
  const maintenanceItems = items.filter((i) => i.kind === "maintenance");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-amber-400" />
            5.18 Gestión de Avisos y Alertas de Mantenimiento
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Controla alertas flotantes (modales) por categoría/proveedor, pausa compras temporalmente y gestiona el modal de bienvenida al Canal de WhatsApp con 1 clic.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white shrink-0"
        >
          <Plus className="h-4 w-4" /> Crear Alerta
        </button>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sky-400 text-xs font-bold">
          <Loader2 className="h-5 w-5 animate-spin" /> Cargando avisos...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Bloque 1: Modal de Bienvenida al Canal de WhatsApp */}
          {waWelcome && (
            <div className="alv-card rounded-2xl p-5 border border-emerald-500/35 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  {renderCardIcon(waWelcome)}
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300 mb-1">
                      BIENVENIDA INICIO · 1 VEZ POR SESIÓN
                    </span>
                    <h2 className="text-sm sm:text-base font-black text-white truncate">
                      {waWelcome.title}
                    </h2>
                    <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                      {waWelcome.message}
                    </p>
                    <p className="text-[11px] text-emerald-300/90 mt-1 truncate">
                      Enlace del canal:{" "}
                      <span className="font-mono">
                        {waWelcome.cta_primary_url || "Sin configurar (edita aquí o en 5.12 Redes)"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === waWelcome.id}
                    onClick={() => void quickPatch(waWelcome, { is_active: !waWelcome.is_active })}
                    className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                      waWelcome.is_active
                        ? "bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/35"
                        : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                    }`}
                  >
                    {waWelcome.is_active ? "Desactivar" : "Activar ⚡"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(waWelcome)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
                  >
                    <Eye className="h-3.5 w-3.5" /> Previsualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(waWelcome)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-sky-300"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar Mensaje
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bloque 2: Alertas de Mantenimiento por Categoría / Proveedor */}
          <div className="space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Avisos y Plantillas de Mantenimiento por Categoría / Proveedor ({maintenanceItems.length})
            </p>

            {maintenanceItems.map((item) => (
              <div
                key={item.id}
                className={`alv-card rounded-2xl p-5 border transition ${
                  item.is_active ? "border-amber-400/50 bg-[#11192B]" : "border-slate-800"
                }`}
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {renderCardIcon(item)}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-white">
                          {item.title}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            item.is_active
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {item.is_active ? "ACTIVO (Mostrando en tienda)" : "INACTIVO (Oculto)"}
                        </span>
                      </div>
                      <p className="text-[11px] text-sky-300 font-semibold">
                        Sección / Categoría: <span className="text-slate-200">{item.target_label}</span>
                      </p>

                      <div className="rounded-xl bg-[#0D1117] border border-slate-800/90 px-3.5 py-2.5 text-xs text-slate-300 mt-1.5 space-y-1">
                        {item.subtitle && <p className="font-bold text-white">{item.subtitle}</p>}
                        <p className="line-clamp-2">{item.message}</p>
                        {item.active_services_note && (
                          <p className="text-[11px] text-amber-200">{item.active_services_note}</p>
                        )}
                      </div>

                      <label className="inline-flex items-center gap-2 pt-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={busyId === item.id}
                          checked={item.pause_purchases}
                          onChange={(e) =>
                            void quickPatch(item, { pause_purchases: e.target.checked })
                          }
                          className="accent-sky-500 h-4 w-4 rounded"
                        />
                        <span>Pausar botón &quot;Comprar&quot; en esta categoría mientras esté activo</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
                    >
                      <Eye className="h-3.5 w-3.5" /> Vista previa
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-sky-300"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Editar Mensaje
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void quickPatch(item, { is_active: !item.is_active })}
                      className={`inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-black transition ${
                        item.is_active
                          ? "bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/35"
                          : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5" />
                      {item.is_active ? "Desactivar" : "Activar"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDelete(item)}
                      title="Eliminar plantilla"
                      className="rounded-xl bg-rose-950/60 hover:bg-rose-900/70 p-2 text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Aviso */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? "Editar Aviso / Plantilla" : "Crear Nuevo Aviso Flotante"}
        subtitle="Configura dónde aparece, el mensaje y si debe pausar las compras temporalmente"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {kind === "maintenance" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-300">
                  Categoría / Sección donde aparece *
                </label>
                <select
                  value={targetScope}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTargetScope(val);
                    const found = scopeOptions.find((o) => o.value === val);
                    if (found) setTargetLabel(found.label);
                  }}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {scopeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300">Icono del Aviso</label>
                <select
                  value={iconType}
                  onChange={(e) =>
                    setIconType(
                      e.target.value as "warning" | "diamond" | "gift" | "flame" | "whatsapp"
                    )
                  }
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="warning">⚠️ Alerta General</option>
                  <option value="diamond">💎 Diamantes</option>
                  <option value="gift">🎁 Pases, Cajas y Fragmentos</option>
                  <option value="flame">🔥 Likes Free Fire</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-300">Título del Modal *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: AVISO: PASES, CAJAS Y FRAGMENTOS"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>

          {kind === "maintenance" && (
            <div>
              <label className="text-xs font-bold text-slate-300">Subtítulo (opcional)</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ej: Servicio Temporalmente Suspendido"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-300">Mensaje Principal *</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
            />
          </div>

          {kind === "maintenance" ? (
            <>
              <div>
                <label className="text-xs font-bold text-slate-300">
                  Nota de servicios que siguen activos (caja destacada)
                </label>
                <input
                  type="text"
                  value={activeServicesNote}
                  onChange={(e) => setActiveServicesNote(e.target.value)}
                  placeholder="Ej: 💎 Diamantes y Likes siguen activos con normalidad."
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300">Texto botón cerrar</label>
                  <input
                    type="text"
                    value={ctaPrimaryText}
                    onChange={(e) => setCtaPrimaryText(e.target.value)}
                    placeholder="ENTENDIDO / SEGUIR EN LA TIENDA"
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300">
                    Enlace opcional a WhatsApp
                  </label>
                  <input
                    type="url"
                    value={whatsappUrl}
                    onChange={(e) => setWhatsappUrl(e.target.value)}
                    placeholder="https://wa.me/..."
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pausePurchases}
                  onChange={(e) => setPausePurchases(e.target.checked)}
                  className="accent-sky-500 h-4 w-4"
                />
                Pausar botón &quot;Comprar&quot; en esta categoría mientras el aviso esté activo
              </label>
            </>
          ) : (
            <>
              <div>
                <label className="text-xs font-bold text-slate-300">
                  Enlace del Canal de WhatsApp *
                </label>
                <input
                  type="url"
                  value={ctaPrimaryUrl}
                  onChange={(e) => setCtaPrimaryUrl(e.target.value)}
                  placeholder="https://whatsapp.com/channel/..."
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300">Texto botón principal</label>
                  <input
                    type="text"
                    value={ctaPrimaryText}
                    onChange={(e) => setCtaPrimaryText(e.target.value)}
                    placeholder="UNIRME AL CANAL DE WHATSAPP →"
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300">Texto botón secundario</label>
                  <input
                    type="text"
                    value={ctaSecondaryText}
                    onChange={(e) => setCtaSecondaryText(e.target.value)}
                    placeholder="Seguir en la tienda / Ver productos"
                    className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-700 px-3.5 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </>
          )}

          <label className="flex items-center gap-2 text-xs font-bold text-emerald-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-emerald-500 h-4 w-4"
            />
            Activar inmediatamente al guardar
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar Plantilla de Aviso"}
          </button>
        </form>
      </Modal>

      {/* Previsualización en vivo */}
      {previewItem?.kind === "whatsapp_channel" ? (
        <WhatsAppChannelModal announcement={previewItem} onClose={() => setPreviewItem(null)} />
      ) : (
        <MaintenanceAlertModal announcement={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </div>
  );
}
