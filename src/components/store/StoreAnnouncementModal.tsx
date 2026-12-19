"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Diamond,
  ExternalLink,
  Flame,
  Gift,
  Megaphone,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";
import type { StoreAnnouncementInfo } from "@/components/providers/AppProvider";

/**
 * Encuentra el aviso de mantenimiento activo más específico para una sección o categoría.
 */
export function findMatchingMaintenanceAlert(
  announcements: StoreAnnouncementInfo[],
  opts: {
    scope?: "home" | "likes" | "ff_gifts" | "catalog_all";
    categoryIds?: string[];
    activeTabName?: string;
  }
): StoreAnnouncementInfo | null {
  const activeMaintenance = announcements.filter(
    (a) => a.is_active && a.kind === "maintenance"
  );
  if (activeMaintenance.length === 0) return null;

  // 1. Coincidencia exacta por category:<uuid>
  if (opts.categoryIds && opts.categoryIds.length > 0) {
    for (const cid of opts.categoryIds) {
      const exact = activeMaintenance.find((a) => a.target_scope === `category:${cid}`);
      if (exact) return exact;
    }
  }

  // 2. Coincidencia por scope específico (ff_gifts, likes, home, catalog_all)
  if (opts.scope) {
    const byScope = activeMaintenance.find((a) => a.target_scope === opts.scope);
    if (byScope) return byScope;
  }

  // 3. Coincidencia inteligente para "diamonds" o "ff_gifts" por nombre de pestaña/subcategoría
  if (opts.activeTabName) {
    const lower = opts.activeTabName.toLowerCase();
    if (/diamant/i.test(lower) && !/pin/i.test(lower)) {
      const diam = activeMaintenance.find((a) => a.target_scope === "diamonds");
      if (diam) return diam;
    }
    if (/pase|caja|fragmento|evo|booyah/i.test(lower)) {
      const gifts = activeMaintenance.find((a) => a.target_scope === "ff_gifts");
      if (gifts) return gifts;
    }
    if (/like/i.test(lower)) {
      const likes = activeMaintenance.find((a) => a.target_scope === "likes");
      if (likes) return likes;
    }
  }

  return null;
}

export function MaintenanceAlertModal({
  announcement,
  onClose,
}: {
  announcement: StoreAnnouncementInfo | null;
  onClose: () => void;
}) {
  if (!announcement) return null;

  const renderIcon = () => {
    switch (announcement.icon_type) {
      case "diamond":
        return <Diamond className="h-5 w-5 text-amber-400 shrink-0" />;
      case "gift":
        return <Gift className="h-5 w-5 text-amber-400 shrink-0" />;
      case "flame":
        return <Flame className="h-5 w-5 text-amber-400 shrink-0" />;
      default:
        return <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl bg-[#0D1320] border border-amber-400/60 shadow-[0_0_45px_rgba(245,158,11,0.22)] p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar aviso"
          className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pt-1 flex items-center justify-center gap-2 text-amber-400">
          {renderIcon()}
          <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-amber-400">
            {announcement.title}
          </h2>
        </div>

        {announcement.subtitle && (
          <p className="text-sm sm:text-base font-extrabold text-white leading-snug">
            {announcement.subtitle}
          </p>
        )}

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
          {announcement.message}
        </p>

        {announcement.active_services_note && (
          <div className="rounded-xl bg-[#161D2F] border border-amber-500/25 px-4 py-3 text-xs font-semibold text-amber-100">
            {announcement.active_services_note}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-[#111827] hover:bg-[#192338] border border-amber-400/60 py-3 px-4 text-xs sm:text-sm font-black uppercase tracking-wide text-white transition"
          >
            {announcement.cta_primary_text || "ENTENDIDO / SEGUIR EN LA TIENDA"}
          </button>

          {announcement.whatsapp_url && (
            <a
              href={announcement.whatsapp_url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 py-2.5 px-4 text-xs font-bold text-emerald-300 transition"
            >
              <MessageCircle className="h-4 w-4" />
              Consultar por WhatsApp
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export function WhatsAppChannelModal({
  announcement,
  onClose,
}: {
  announcement: StoreAnnouncementInfo | null;
  onClose: () => void;
}) {
  if (!announcement) return null;

  const channelUrl = announcement.cta_primary_url || announcement.whatsapp_url || "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[#0D1320] border border-emerald-400/50 shadow-[0_0_50px_rgba(16,185,129,0.22)] p-6 sm:p-7 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar bienvenida"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Emblema WhatsApp + Megáfono */}
        <div className="flex justify-center pt-1">
          <div className="relative">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center shadow-lg shadow-emerald-500/35">
              <MessageCircle className="h-9 w-9 text-white fill-white/15" />
            </div>
            <span className="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-rose-500 border-2 border-[#0D1320] flex items-center justify-center shadow">
              <Megaphone className="h-3.5 w-3.5 text-white" />
            </span>
            <Sparkles className="h-4 w-4 text-sky-300 absolute -left-5 top-1 animate-pulse" />
            <Sparkles className="h-3.5 w-3.5 text-amber-300 absolute -right-4 bottom-0 animate-pulse" />
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white leading-tight">
            {announcement.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
            {announcement.message}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {channelUrl ? (
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 py-3.5 px-5 text-xs sm:text-sm font-black uppercase tracking-wide text-white shadow-lg shadow-emerald-500/30 transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{announcement.cta_primary_text || "UNIRME AL CANAL DE WHATSAPP"}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 py-3.5 px-5 text-xs sm:text-sm font-black uppercase tracking-wide text-white shadow-lg shadow-emerald-500/30"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{announcement.cta_primary_text || "UNIRME AL CANAL DE WHATSAPP"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-[#161D2F] hover:bg-[#1E2940] border border-slate-700/80 py-3 px-4 text-xs sm:text-sm font-bold text-slate-200 transition"
          >
            {announcement.cta_secondary_text || "Seguir en la tienda / Ver productos"}
          </button>
        </div>
      </div>
    </div>
  );
}
