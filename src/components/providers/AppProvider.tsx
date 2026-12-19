"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { CurrencyInfo, CustomerRank, UserRole } from "@/lib/constants";
import { buildGoogleFontsHref, getFontCss } from "@/lib/fonts";

export interface BrandingState {
  store_name: string;
  logo_url: string | null;
  favicon_url?: string | null;
  hero_media_type: "image" | "video";
  hero_media_url: string | null;
  hero_title: string;
  hero_subtitle: string;
  hero_cta_text: string;
  hero_cta_url: string;
  primary_color: string;
  accent_color: string;
  button_radius: string;
  button_style: string;
  christmas_mode: boolean;
  snow_enabled: boolean;
  show_hero_badge?: boolean;
  show_hero_highlights?: boolean;
  whatsapp_number: string;
  whatsapp_message: string;
  footer_description: string;
  maintenance_mode: boolean;
  font_headings?: string;
  font_body?: string;
  font_buttons?: string;
  font_catalog?: string;
  default_gift_message?: string | null;
  allow_reseller_gift_message?: boolean;
  likes_layout?: "grid" | "row";
}

export interface ProfileState {
  id: string;
  full_name: string;
  email: string;
  whatsapp_country_code: string;
  whatsapp_number: string;
  country: string | null;
  nickname: string | null;
  age: number | null;
  avatar_url: string | null;
  bio: string | null;
  role: UserRole;
  rank: CustomerRank;
  base_rank: CustomerRank;
  rank_expires_at: string | null;
  admin_permissions: string[];
  is_guest: boolean;
  is_suspended: boolean;
  mfa_required: boolean;
  default_gift_message?: string | null;
}

export interface PaymentMethodInfo {
  id: string;
  name: string;
  kind: "wallet" | "binance_pay" | "manual";
  currency_code: string;
  instructions: string | null;
  account_details: Record<string, string>;
  binance_pay_id: string | null;
  binance_email: string | null;
  qr_image_url: string | null;
  logo_url: string | null;
  auto_verify: boolean;
  allow_topup: boolean;
  allow_checkout: boolean;
}

export interface SocialLinkInfo {
  id: string;
  label: string;
  icon_url: string | null;
  url: string;
}

export interface StoreAnnouncementInfo {
  id: string;
  kind: "maintenance" | "whatsapp_channel";
  target_scope: string;
  target_label: string;
  is_active: boolean;
  pause_purchases: boolean;
  title: string;
  subtitle: string | null;
  message: string;
  active_services_note: string | null;
  cta_primary_text: string;
  cta_primary_url: string | null;
  cta_secondary_text: string | null;
  whatsapp_url: string | null;
  icon_type: "warning" | "diamond" | "gift" | "flame" | "whatsapp";
  sort_order: number;
}

interface AppContextValue {
  branding: BrandingState;
  currencies: CurrencyInfo[];
  activeCurrency: CurrencyInfo;
  setCurrencyCode: (code: string) => void;
  paymentMethods: PaymentMethodInfo[];
  socialLinks: SocialLinkInfo[];
  announcements: StoreAnnouncementInfo[];
  profile: ProfileState | null;
  effectiveRank: CustomerRank;
  walletBalanceUsd: string;
  unreadNotifications: number;
  topupModalOpen: boolean;
  openTopupModal: () => void;
  closeTopupModal: () => void;
  refreshUserState: () => Promise<void>;
  refreshGlobalConfig: () => Promise<void>;
}

const DEFAULT_BRANDING: BrandingState = {
  store_name: "ALV SHOP",
  logo_url: null,
  hero_media_type: "image",
  hero_media_url: null,
  hero_title: "Recargas y servicios digitales al instante",
  hero_subtitle: "Diamantes, streaming y gift cards con acreditación automática.",
  hero_cta_text: "Ir a la tienda",
  hero_cta_url: "/tienda",
  primary_color: "#0066FF",
  accent_color: "#38BDF8",
  button_radius: "xl",
  button_style: "solid",
  christmas_mode: true,
  snow_enabled: true,
  whatsapp_number: "",
  whatsapp_message: "Hola ALV SHOP, necesito ayuda.",
  footer_description: "Tu tienda de confianza para recargas, streaming y productos digitales.",
  maintenance_mode: false,
};

const DEFAULT_CURRENCY: CurrencyInfo = {
  code: "USDT",
  name: "Tether (USDT)",
  symbol: "$",
  rate_to_usd: 1,
  decimals: 2,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  initialBranding,
  initialCurrencies,
  initialPaymentMethods,
  initialSocialLinks,
  initialAnnouncements,
  initialProfile,
  initialBalanceUsd,
  initialUnreadCount,
}: {
  children: React.ReactNode;
  initialBranding?: Partial<BrandingState> | null;
  initialCurrencies?: CurrencyInfo[];
  initialPaymentMethods?: PaymentMethodInfo[];
  initialSocialLinks?: SocialLinkInfo[];
  initialAnnouncements?: StoreAnnouncementInfo[];
  initialProfile?: ProfileState | null;
  initialBalanceUsd?: string;
  initialUnreadCount?: number;
}) {
  const [branding, setBranding] = useState<BrandingState>({
    ...DEFAULT_BRANDING,
    ...(initialBranding || {}),
  });
  const [currencies, setCurrencies] = useState<CurrencyInfo[]>(
    initialCurrencies?.length ? initialCurrencies : [DEFAULT_CURRENCY]
  );
  const [currencyCode, setCurrencyCodeState] = useState<string>("USDT");
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>(
    initialPaymentMethods || []
  );
  const [socialLinks, setSocialLinks] = useState<SocialLinkInfo[]>(initialSocialLinks || []);
  const [announcements, setAnnouncements] = useState<StoreAnnouncementInfo[]>(
    initialAnnouncements || []
  );
  const [profile, setProfile] = useState<ProfileState | null>(initialProfile || null);
  const [walletBalanceUsd, setWalletBalanceUsd] = useState<string>(initialBalanceUsd || "0.0000");
  const [unreadNotifications, setUnreadNotifications] = useState<number>(initialUnreadCount || 0);
  const [topupModalOpen, setTopupModalOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("alv_v2_currency");
      if (saved) setCurrencyCodeState(saved);
    } catch {
      // ignore
    }
  }, []);

  // Aplica tipografías dinámicas y colores desde 5.8 Branding
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (branding.primary_color) root.style.setProperty("--alv-primary", branding.primary_color);
    if (branding.accent_color) root.style.setProperty("--alv-accent", branding.accent_color);

    const fHeadings = branding.font_headings || "Inter";
    const fBody = branding.font_body || "Inter";
    const fButtons = branding.font_buttons || "Inter";
    const fCatalog = branding.font_catalog || "Inter";

    const cssH = getFontCss(fHeadings);
    const cssB = getFontCss(fBody);
    const cssBtn = getFontCss(fButtons);
    const cssCat = getFontCss(fCatalog);

    if (cssH) root.style.setProperty("--alv-font-headings", cssH);
    if (cssB) root.style.setProperty("--alv-font-body", cssB);
    if (cssBtn) root.style.setProperty("--alv-font-buttons", cssBtn);
    if (cssCat) root.style.setProperty("--alv-font-catalog", cssCat);

    const uniqueFonts = Array.from(new Set([fHeadings, fBody, fButtons, fCatalog])).filter(
      (f) => f && f !== "Inter"
    );
    if (uniqueFonts.length > 0) {
      let link = document.getElementById("alv-branding-fonts") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.id = "alv-branding-fonts";
        link.rel = "stylesheet";
        document.head.appendChild(link);
      }
      const nextHref = buildGoogleFontsHref(uniqueFonts);
      if (link.href !== nextHref) link.href = nextHref;
    }

    // Sincronizar favicon dinámicamente en el navegador (usa favicon_url o fallback a logo_url)
    const activeFavicon = branding.favicon_url || branding.logo_url || null;
    if (activeFavicon) {
      const rels = ["icon", "shortcut icon", "apple-touch-icon"];
      for (const rel of rels) {
        let iconEl = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
        if (!iconEl) {
          iconEl = document.createElement("link");
          iconEl.rel = rel;
          document.head.appendChild(iconEl);
        }
        if (iconEl.href !== activeFavicon) {
          iconEl.href = activeFavicon;
        }
      }
    }
  }, [
    branding.primary_color,
    branding.accent_color,
    branding.font_headings,
    branding.font_body,
    branding.font_buttons,
    branding.font_catalog,
    branding.favicon_url,
    branding.logo_url,
  ]);

  const setCurrencyCode = useCallback((code: string) => {
    setCurrencyCodeState(code);
    try {
      window.localStorage.setItem("alv_v2_currency", code);
    } catch {
      // ignore
    }
  }, []);

  const activeCurrency = useMemo(() => {
    return currencies.find((c) => c.code === currencyCode) || currencies[0] || DEFAULT_CURRENCY;
  }, [currencies, currencyCode]);

  const effectiveRank: CustomerRank = useMemo(() => {
    if (!profile) return "cliente_g4";
    if (!profile.rank_expires_at) return profile.rank;
    return new Date(profile.rank_expires_at).getTime() > Date.now()
      ? profile.rank
      : profile.base_rank;
  }, [profile]);

  const refreshUserState = useCallback(async () => {
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setProfile(data.profile ?? null);
      setWalletBalanceUsd(data.balanceUsd ?? "0.0000");
      setUnreadNotifications(data.unreadNotifications ?? 0);
    } catch {
      // ignore transient network error
    }
  }, []);

  const refreshGlobalConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.branding) setBranding((prev) => ({ ...prev, ...data.branding }));
      if (data.currencies?.length) setCurrencies(data.currencies);
      if (data.paymentMethods) setPaymentMethods(data.paymentMethods);
      if (data.socialLinks) setSocialLinks(data.socialLinks);
      if (Array.isArray(data.announcements)) setAnnouncements(data.announcements);
    } catch {
      // ignore
    }
  }, []);

  // Suscripción a canales privados Realtime con UUID v4 (Sección 6.3)
  useEffect(() => {
    if (!profile || profile.is_guest) return;
    const supabase = getSupabaseBrowserClient();

    const walletCh = supabase
      .channel(`wallet:user:${profile.id}`, { config: { private: true } })
      .on("broadcast", { event: "wallet_changed" }, () => {
        void refreshUserState();
      })
      .on("broadcast", { event: "topup_changed" }, () => {
        void refreshUserState();
      })
      .subscribe();

    const notifCh = supabase
      .channel(`notifications:user:${profile.id}`, { config: { private: true } })
      .on("broadcast", { event: "notification" }, () => {
        void refreshUserState();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(walletCh);
      void supabase.removeChannel(notifCh);
    };
  }, [profile, refreshUserState]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      void refreshUserState();
    });
    return () => subscription.unsubscribe();
  }, [refreshUserState]);

  const value = useMemo<AppContextValue>(
    () => ({
      branding,
      currencies,
      activeCurrency,
      setCurrencyCode,
      paymentMethods,
      socialLinks,
      announcements,
      profile,
      effectiveRank,
      walletBalanceUsd,
      unreadNotifications,
      topupModalOpen,
      openTopupModal: () => setTopupModalOpen(true),
      closeTopupModal: () => setTopupModalOpen(false),
      refreshUserState,
      refreshGlobalConfig,
    }),
    [
      branding,
      currencies,
      activeCurrency,
      setCurrencyCode,
      paymentMethods,
      socialLinks,
      announcements,
      profile,
      effectiveRank,
      walletBalanceUsd,
      unreadNotifications,
      topupModalOpen,
      refreshUserState,
      refreshGlobalConfig,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <div
        style={
          {
            "--alv-primary": branding.primary_color || "#0066FF",
            "--alv-accent": branding.accent_color || "#38BDF8",
          } as React.CSSProperties
        }
        className="min-h-screen flex flex-col bg-[#090B10] text-slate-100"
      >
        {children}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp debe usarse dentro de AppProvider");
  return ctx;
}
