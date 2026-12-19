"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  BellRing,
  Coins,
  Flame,
  FolderTree,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  Megaphone,
  Menu,
  MessageSquare,
  Palette,
  Plug,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Tv,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import type { AdminPermission } from "@/lib/constants";

const ADMIN_NAV: {
  href: string;
  label: string;
  permission: AdminPermission;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { href: "/admin", label: "5.1 Dashboard", permission: "dashboard", icon: BarChart3 },
  { href: "/admin/pedidos", label: "5.2 Gestor de Pedidos", permission: "orders", icon: ShoppingBag },
  { href: "/admin/saldo", label: "5.3 Verificación de Saldo", permission: "wallet", icon: Wallet },
  { href: "/admin/usuarios", label: "5.4 Usuarios y Roles", permission: "users", icon: Users },
  { href: "/admin/catalogo", label: "5.5 Catálogo Multinivel", permission: "catalog", icon: FolderTree },
  { href: "/admin/stock", label: "5.6 Stock Streaming", permission: "stock", icon: Tv },
  { href: "/admin/monedas", label: "5.7 Monedas y Pagos", permission: "finance", icon: Coins },
  { href: "/admin/branding", label: "5.8 Branding y Logo", permission: "branding", icon: Palette },
  { href: "/admin/cupones", label: "5.9 Cupones y Rangos", permission: "coupons", icon: Ticket },
  { href: "/admin/soporte", label: "5.10 Soporte WhatsApp", permission: "support", icon: MessageSquare },
  { href: "/admin/feed", label: "5.11 Moderación Feed", permission: "feed", icon: ImageIcon },
  { href: "/admin/redes", label: "5.12 Redes Oficiales", permission: "social", icon: Globe },
  { href: "/admin/integraciones", label: "5.13 Integraciones y Bot", permission: "integrations", icon: Plug },
  { href: "/admin/links-pago", label: "5.14 Pool Links de Pago", permission: "payment_links", icon: Link2 },
  { href: "/admin/notificaciones", label: "5.15 Notificaciones Push", permission: "notifications", icon: BellRing },
  { href: "/admin/pines", label: "5.16 Bóveda y Bot Pines", permission: "orders", icon: KeyRound },
  { href: "/admin/likes", label: "5.17 Likes Free Fire", permission: "catalog", icon: Flame },
  { href: "/admin/avisos", label: "5.18 Avisos y Mantenimiento", permission: "branding", icon: Megaphone },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, branding } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Gestión 2FA / MFA TOTP para Administradores (Sección 6.4.1)
  const [mfaStatus, setMfaStatus] = useState<{
    checked: boolean;
    aal: string;
    hasTotp: boolean;
    factorId?: string;
  }>({ checked: false, aal: "aal1", hasTotp: false });
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  const isAdmin =
    profile &&
    !profile.is_guest &&
    (profile.role === "admin_principal" || profile.role === "admin_secundario");

  useEffect(() => {
    if (!isAdmin) return;
    const supabase = getSupabaseBrowserClient();
    Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]).then(([aalRes, factorsRes]) => {
      const verifiedTotp = factorsRes.data?.totp?.find((f) => f.status === "verified");
      setMfaStatus({
        checked: true,
        aal: aalRes.data?.currentLevel || "aal1",
        hasTotp: Boolean(verifiedTotp),
        factorId: verifiedTotp?.id,
      });
    });
  }, [isAdmin]);

  async function startEnrollTotp() {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "ALV SHOP Admin 2FA",
    });
    if (error || !data) {
      toast.error(error?.message || "No se pudo iniciar el registro 2FA");
      return;
    }
    setEnrollData({
      factorId: data.id,
      qrSvg: data.totp.qr_code,
      secret: data.totp.secret,
    });
    setMfaModalOpen(true);
  }

  async function verifyTotp(e: React.FormEvent) {
    e.preventDefault();
    const targetFactor = enrollData?.factorId || mfaStatus.factorId;
    if (!targetFactor || totpCode.length !== 6) return;

    setVerifyingMfa(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: targetFactor,
        code: totpCode,
      });
      if (error) throw error;
      toast.success("Autenticación 2FA verificada correctamente.");
      setMfaStatus({ checked: true, aal: "aal2", hasTotp: true, factorId: targetFactor });
      setEnrollData(null);
      setTotpCode("");
      setMfaModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Código 2FA incorrecto");
    } finally {
      setVerifyingMfa(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090B10] px-4">
        <div className="max-w-md alv-card rounded-2xl p-8 text-center space-y-4">
          <Lock className="h-10 w-10 text-rose-400 mx-auto" />
          <h1 className="text-xl font-black text-white">Acceso Restringido · Backoffice</h1>
          <p className="text-xs text-slate-400">
            Esta sección requiere credenciales activas de Admin Principal o Admin Secundario.
          </p>
          <div className="flex justify-center gap-3">
            <Link href="/login" className="rounded-xl alv-glow-btn px-5 py-2.5 text-xs font-bold text-white">
              Iniciar Sesión
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-xs font-bold text-slate-300"
            >
              Volver a la Tienda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Si el admin ya tiene factor TOTP verificado pero la sesión actual está en aal1, exigir 2FA antes de operar
  if (mfaStatus.checked && mfaStatus.hasTotp && mfaStatus.aal !== "aal2") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090B10] px-4">
        <form onSubmit={verifyTotp} className="max-w-sm w-full alv-card rounded-2xl p-6 space-y-4">
          <div className="text-center space-y-1">
            <KeyRound className="h-9 w-9 text-amber-400 mx-auto" />
            <h1 className="text-lg font-black text-white">Verificación 2FA Obligatoria</h1>
            <p className="text-xs text-slate-400">
              Ingresa el código de 6 dígitos de tu aplicación autenticadora para desbloquear el Backoffice.
            </p>
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="000000"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 py-3 text-center font-mono text-lg font-black tracking-widest text-white"
          />
          <button
            type="submit"
            disabled={verifyingMfa || totpCode.length !== 6}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {verifyingMfa ? "Verificando..." : "Desbloquear Panel Admin"}
          </button>
        </form>
      </div>
    );
  }

  const allowedNav = ADMIN_NAV.filter(
    (item) =>
      profile.role === "admin_principal" ||
      profile.admin_permissions.includes(item.permission)
  );

  return (
    <div className="min-h-screen flex bg-[#090B10] text-slate-100">
      {/* Sidebar Desktop */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-[#0D1117] border-r border-sky-500/20 flex flex-col transition-transform lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
          {branding.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logo_url}
              alt={branding.store_name}
              className="h-8 w-8 rounded-xl object-contain bg-[#111827] border border-slate-800"
            />
          ) : (
            <div className="h-8 w-8 rounded-xl alv-glow-btn flex items-center justify-center text-xs font-black text-white">
              ALV
            </div>
          )}
            <div>
              <p className="text-xs font-black text-white">{branding.store_name} Admin</p>
              <p className="text-[10px] text-amber-300 font-bold uppercase">
                {profile.role === "admin_principal" ? "Admin Principal" : "Admin Secundario"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition",
                  active
                    ? "bg-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                    : "text-slate-300 hover:bg-[#161E31] hover:text-white"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-800/80">
            <Link
              href="/tienda"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-extrabold text-sky-300 bg-sky-500/10 border border-sky-500/25 hover:bg-sky-500/20 hover:text-white transition"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">Volver a la Tienda</span>
            </Link>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          {!mfaStatus.hasTotp ? (
            <button
              type="button"
              onClick={startEnrollTotp}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
            >
              <KeyRound className="h-3.5 w-3.5" /> Activar 2FA (MFA)
            </button>
          ) : (
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 py-1.5 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Sesión 2FA Protegida
            </div>
          )}

          <Link
            href="/"
            className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] border border-slate-800 hover:border-sky-500/40 py-2 text-xs font-bold text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a la Tienda
          </Link>
        </div>
      </aside>

      {/* Contenido Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-800/80 bg-[#0D1117]/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden rounded-xl bg-[#111827] border border-slate-800 p-2 text-slate-200"
          >
            <Menu className="h-5 w-5" />
          </button>
          <p className="text-xs font-bold text-slate-400">
            Backoffice Operativo · <span className="text-sky-400">{profile.email}</span>
          </p>
          <Link
            href="/notificaciones"
            className="text-xs font-bold text-sky-400 hover:text-sky-300"
          >
            Alertas Push →
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">{children}</main>
      </div>

      {/* Modal Configuración Inicial 2FA TOTP */}
      <Modal
        open={mfaModalOpen}
        onClose={() => setMfaModalOpen(false)}
        title="Configurar Autenticación de Dos Factores (2FA)"
        subtitle="Escanea este código QR con Google Authenticator o Authy"
      >
        {enrollData && (
          <form onSubmit={verifyTotp} className="space-y-4">
            <div className="bg-white rounded-xl p-4 w-48 h-48 mx-auto flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enrollData.qrSvg} alt="QR 2FA" className="h-full w-full object-contain" />
            </div>
            <p className="text-center text-[11px] text-slate-400">
              Clave manual: <code className="text-sky-300 font-mono">{enrollData.secret}</code>
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Código de 6 dígitos"
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 py-2.5 text-center font-mono text-base font-bold text-white"
            />
            <button
              type="submit"
              disabled={verifyingMfa || totpCode.length !== 6}
              className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {verifyingMfa ? "Confirmando..." : "Confirmar y Activar 2FA"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
