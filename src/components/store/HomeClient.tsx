"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Flame,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Tv,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { CheckoutModal, type PurchasableItem } from "@/components/store/CheckoutModal";
import { CatalogExplorer } from "@/components/store/CatalogExplorer";
import {
  MaintenanceAlertModal,
  WhatsAppChannelModal,
  findMatchingMaintenanceAlert,
} from "@/components/store/StoreAnnouncementModal";

interface CategoryCard {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  has_children: boolean;
}

export function HomeClient({
  initialCategories,
  initialFeatured,
}: {
  initialCategories?: CategoryCard[];
  initialFeatured?: PurchasableItem[];
}) {
  const { branding, activeCurrency, announcements } = useApp();
  const [categories, setCategories] = useState<CategoryCard[]>(initialCategories || []);
  const [featuredItems, setFeaturedItems] = useState<PurchasableItem[]>(initialFeatured || []);
  const [selectedItem, setSelectedItem] = useState<PurchasableItem | null>(null);
  const [dismissedHomeAlert, setDismissedHomeAlert] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);

  const homeMaintenance = findMatchingMaintenanceAlert(announcements, { scope: "home" });
  const waChannelAnnouncement =
    announcements.find((a) => a.is_active && a.kind === "whatsapp_channel") || null;

  useEffect(() => {
    // Regla: mostrar el modal del Canal de WhatsApp solo 1 vez por visita/sesión
    // y nunca encimarlo si hay un aviso de mantenimiento activo en Inicio.
    if (!waChannelAnnouncement || homeMaintenance) return;
    try {
      const seenKey = `alv_wa_channel_seen_${waChannelAnnouncement.id}`;
      if (!window.sessionStorage.getItem(seenKey)) {
        setShowWaModal(true);
      }
    } catch {
      setShowWaModal(true);
    }
  }, [waChannelAnnouncement, homeMaintenance]);

  function closeWaModal() {
    setShowWaModal(false);
    if (waChannelAnnouncement) {
      try {
        window.sessionStorage.setItem(`alv_wa_channel_seen_${waChannelAnnouncement.id}`, "1");
      } catch {
        // ignore
      }
    }
  }

  useEffect(() => {
    if (initialCategories !== undefined) return;
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((data) => {
        setCategories(data.categories || []);
        setFeaturedItems(data.featuredSellable || []);
      })
      .catch(() => {});
  }, [initialCategories]);

  return (
    <div className="space-y-14 pb-16">
      {/* 2.3 Sección Hero (100% dinámica desde Panel Admin -> Branding) */}
      <section className="relative overflow-hidden border-b border-sky-500/20">
        {branding.hero_media_url && branding.hero_media_type === "video" ? (
          <video
            src={branding.hero_media_url}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
        ) : branding.hero_media_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.hero_media_url}
            alt={branding.hero_title}
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(0,102,255,0.16),_transparent_70%)]" />
        )}

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
          <div
            className={cn(
              "max-w-3xl space-y-6 rounded-3xl p-6 sm:p-10 bg-[#0D1117]/70 backdrop-blur-md",
              branding.christmas_mode ? "alv-frost-border" : "border border-sky-500/20"
            )}
          >
            {branding.show_hero_badge && (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0066FF]/15 border border-sky-400/40 px-3.5 py-1 text-xs font-bold text-sky-300">
                {branding.christmas_mode ? (
                  <>
                    <Snowflake className="h-3.5 w-3.5 text-sky-200" />
                    <span>Edición Especial Cyber-Christmas · Entrega Instantánea 24/7</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                    <span>Plataforma Oficial ALV SHOP v2.0 · Entrega Automática</span>
                  </>
                )}
              </div>
            )}

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
              {branding.hero_title}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
              {branding.hero_subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={branding.hero_cta_url || "/tienda"}
                className="inline-flex items-center gap-2 rounded-xl alv-glow-btn px-6 py-3.5 text-sm font-extrabold text-white"
              >
                <span>{branding.hero_cta_text || "Ir a la tienda"}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/likes"
                className="inline-flex items-center gap-2 rounded-xl bg-[#111827] border border-sky-500/30 hover:border-sky-400 px-5 py-3.5 text-sm font-bold text-sky-200 transition"
              >
                <Flame className="h-4 w-4 text-amber-400" /> Likes Free Fire
              </Link>
            </div>

            {branding.show_hero_highlights && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800/80 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>Bot Binance Pay en &lt; 3 segundos</span>
                </div>
                <div className="flex items-center gap-2">
                  <Tv className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>Despacho automático de Streaming</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Tarifas VIP para Revendedores</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2.4 Catálogo en Cápsulas + Grid 2 Columnas en Móvil */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-400">
              Catálogo Oficial
            </p>
            <h2 className="text-2xl font-black text-white mt-1">Explora por Categoría</h2>
          </div>
          <Link
            href="/tienda"
            className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:text-sky-300"
          >
            Ir a la tienda <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <CatalogExplorer showSearch={false} compactHeader />
      </section>

      {/* Productos de compra rápida */}
      {featuredItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-400">
              Compra Directa
            </p>
            <h2 className="text-2xl font-black text-white mt-1">Productos Destacados</h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {featuredItems.map((item) => (
              <div
                key={item.id}
                className="alv-card alv-card-hover rounded-2xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="h-32 w-full rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Sparkles className="h-8 w-8 text-sky-400/70" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white line-clamp-1">{item.name}</h3>
                    {item.stock_available !== null && (
                      <span className="inline-block mt-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        Stock inmediato: {item.stock_available}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <span className="text-sm font-black text-sky-300">
                    {formatMoney(item.price_usd, activeCurrency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="rounded-xl alv-glow-btn px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Comprar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <CheckoutModal item={selectedItem} onClose={() => setSelectedItem(null)} />

      <MaintenanceAlertModal
        announcement={!dismissedHomeAlert ? homeMaintenance : null}
        onClose={() => setDismissedHomeAlert(true)}
      />

      <WhatsAppChannelModal
        announcement={showWaModal && !homeMaintenance ? waChannelAnnouncement : null}
        onClose={closeWaModal}
      />
    </div>
  );
}
