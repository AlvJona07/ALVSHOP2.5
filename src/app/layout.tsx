import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import {
  AppProvider,
  type BrandingState,
  type PaymentMethodInfo,
  type ProfileState,
  type SocialLinkInfo,
} from "@/components/providers/AppProvider";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CurrencyInfo } from "@/lib/constants";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  let storeName = "ALV SHOP";
  let faviconUrl: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("branding_settings")
      .select("store_name, favicon_url")
      .eq("id", 1)
      .maybeSingle();
    if (data?.store_name) storeName = data.store_name;
    if (data?.favicon_url) faviconUrl = data.favicon_url;
  } catch {
    // fallback metadata
  }

  return {
    title: `${storeName} · Recargas, Streaming y Gift Cards al Instante`,
    description:
      `Plataforma oficial ${storeName} para recargas, cuentas de Streaming automáticas y acreditación instantánea vía Binance Pay.`,
    manifest: "/manifest.json",
    ...(faviconUrl
      ? {
          icons: {
            icon: faviconUrl,
            shortcut: faviconUrl,
            apple: faviconUrl,
          },
        }
      : {}),
  };
}

export const viewport: Viewport = {
  themeColor: "#090B10",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let initialBranding: Partial<BrandingState> | null = null;
  let initialCurrencies: CurrencyInfo[] = [];
  let initialPaymentMethods: PaymentMethodInfo[] = [];
  let initialSocialLinks: SocialLinkInfo[] = [];
  let initialProfile: ProfileState | null = null;
  let initialBalanceUsd = "0.0000";
  let initialUnreadCount = 0;

  try {
    const supabase = await createSupabaseServerClient();

    const [brandingRes, curRes, pmRes, socialRes, authRes] = await Promise.all([
      supabase.from("branding_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("currencies")
        .select("code, name, symbol, rate_to_usd, decimals")
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("payment_methods")
        .select("*")
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("social_links")
        .select("id, label, icon_url, url")
        .eq("is_active", true)
        .order("sort_order"),
      supabase.auth.getUser(),
    ]);

    if (brandingRes.data) {
      initialBranding = {
        ...brandingRes.data,
        hero_media_type:
          brandingRes.data.hero_media_type === "video" ? "video" : "image",
      };
    }
    if (curRes.data) initialCurrencies = curRes.data;
    if (pmRes.data) {
      initialPaymentMethods = pmRes.data.map((m) => ({
        ...m,
        account_details:
          m.account_details && typeof m.account_details === "object" && !Array.isArray(m.account_details)
            ? (m.account_details as Record<string, string>)
            : {},
      }));
    }
    if (socialRes.data) initialSocialLinks = socialRes.data;

    const user = authRes.data?.user;
    if (user) {
      const [profRes, walletRes, notifRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("wallets").select("balance").eq("user_id", user.id).maybeSingle(),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .is("read_at", null),
      ]);

      if (profRes.data && !profRes.data.is_suspended) {
        initialProfile = {
          ...profRes.data,
          email: String(profRes.data.email),
          nickname: profRes.data.nickname ? String(profRes.data.nickname) : null,
          admin_permissions: Array.isArray(profRes.data.admin_permissions)
            ? (profRes.data.admin_permissions as string[])
            : [],
        };
      }
      if (walletRes.data) {
        initialBalanceUsd = String(walletRes.data.balance ?? "0.0000");
      }
      initialUnreadCount = notifRes.count || 0;
    }
  } catch {
    // Render con valores base en caso de arranque en frío
  }

  return (
    <html lang="es" className="dark">
      <body className={`${inter.className} bg-[#090B10] text-slate-100 antialiased`}>
        <AppProvider
          initialBranding={initialBranding}
          initialCurrencies={initialCurrencies}
          initialPaymentMethods={initialPaymentMethods}
          initialSocialLinks={initialSocialLinks}
          initialProfile={initialProfile}
          initialBalanceUsd={initialBalanceUsd}
          initialUnreadCount={initialUnreadCount}
        >
          {children}
          <Toaster
            theme="dark"
            position="top-right"
            richColors
            toastOptions={{
              style: {
                background: "#111827",
                border: "1px solid rgba(56, 189, 248, 0.3)",
                color: "#F1F5F9",
              },
            }}
          />
        </AppProvider>
      </body>
    </html>
  );
}
