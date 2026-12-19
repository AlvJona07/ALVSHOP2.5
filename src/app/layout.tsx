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
  type StoreAnnouncementInfo,
} from "@/components/providers/AppProvider";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCachedBootstrap } from "@/lib/cache/site-config";
import type { CurrencyInfo } from "@/lib/constants";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  let storeName = "ALV SHOP";
  let faviconUrl: string | null = null;
  try {
    const { branding } = await getCachedBootstrap();
    if (branding?.store_name) storeName = branding.store_name;
    faviconUrl = branding?.favicon_url || branding?.logo_url || null;
  } catch {
    // fallback metadata
  }

  return {
    title: `${storeName} · Recargas, Streaming y Gift Cards al Instante`,
    description: `Plataforma oficial ${storeName} para recargas, cuentas de Streaming automáticas y acreditación instantánea vía Binance Pay.`,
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
  let initialAnnouncements: StoreAnnouncementInfo[] = [];
  let initialProfile: ProfileState | null = null;
  let initialBalanceUsd = "0.0000";
  let initialUnreadCount = 0;

  try {
    const [bootstrap, supabase] = await Promise.all([
      getCachedBootstrap(),
      Promise.resolve(createSupabaseServerClient()),
    ]);

    initialBranding = bootstrap.branding;
    initialCurrencies = bootstrap.currencies;
    initialPaymentMethods = bootstrap.paymentMethods;
    initialSocialLinks = bootstrap.socialLinks;
    initialAnnouncements = bootstrap.announcements || [];

    const authRes = await supabase.auth.getUser();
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
          initialAnnouncements={initialAnnouncements}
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
