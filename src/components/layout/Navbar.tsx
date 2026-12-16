"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  FileText,
  Flame,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquareHeart,
  MessageCircle,
  Plus,
  Shield,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
  Snowflake,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    branding,
    currencies,
    activeCurrency,
    setCurrencyCode,
    profile,
    walletBalanceUsd,
    unreadNotifications,
    openTopupModal,
    refreshUserState,
  } = useApp();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdmin =
    profile &&
    !profile.is_guest &&
    (profile.role === "admin_principal" || profile.role === "admin_secundario");

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await refreshUserState();
      setDrawerOpen(false);
      toast.success("Sesión cerrada correctamente.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("No se pudo cerrar la sesión.");
    }
  }

  const navItems = [
    { href: "/", label: "Inicio", icon: Home },
    { href: "/tienda", label: "Tienda", icon: ShoppingBag },
    { href: "/perfil", label: "Perfil y Billetera", icon: User },
    { href: "/likes", label: "Likes Free Fire", icon: Flame },
    { href: "/comunidad", label: "Comunidad y Feed", icon: Users },
    { href: "/sugerencias", label: "Sugerencias", icon: MessageSquareHeart },
    { href: "/soporte", label: "Soporte en Vivo", icon: MessageCircle },
    { href: "/notificaciones", label: "Notificaciones Push", icon: Bell },
  ];

  const legalItems = [
    { href: "/legal/terminos", label: "Términos y Condiciones" },
    { href: "/legal/privacidad", label: "Términos de Privacidad" },
    { href: "/legal/reembolsos", label: "Política de Reembolsos" },
  ];

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-40 w-full bg-[#090B10]/90 backdrop-blur-md border-b",
          branding.christmas_mode ? "border-sky-400/25" : "border-slate-800/80"
        )}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-3 sm:px-6 gap-2">
          {/* Lado Izquierdo: Menú Hamburguesa + Marca */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú de navegación"
              className="rounded-xl bg-[#111827] border border-sky-500/25 p-2 text-slate-200 hover:border-[#0066FF] hover:text-white transition"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href="/" className="flex items-center gap-2.5 group">
              {branding.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branding.logo_url}
                  alt={branding.store_name}
                  className="h-8 w-8 rounded-lg object-contain"
                />
              ) : (
                <div className="relative flex h-9 w-9 items-center justify-center rounded-xl alv-glow-btn font-black text-white text-sm">
                  ALV
                  {branding.christmas_mode && (
                    <Snowflake className="absolute -right-1 -top-1 h-3.5 w-3.5 text-sky-200 drop-shadow" />
                  )}
                </div>
              )}
              <div className="hidden sm:flex flex-col">
                <span className="text-sm font-black tracking-wide text-white group-hover:text-sky-400 transition flex items-center gap-1.5">
                  {branding.store_name}
                  {branding.christmas_mode && (
                    <span className="rounded-full bg-sky-500/15 border border-sky-300/30 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                      NAVIDAD
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-slate-400">Recargas & Streaming</span>
              </div>
            </Link>
          </div>

          {/* Lado Derecho: Solo Registrar/Iniciar para invitados; Moneda, Saldo, Notificaciones y Perfil para autenticados */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {profile && !profile.is_guest ? (
              <>
                {/* Selector de Moneda vinculado a las divisas creadas en el Panel Admin */}
                {currencies.length > 0 && (
                  <select
                    aria-label="Seleccionar moneda activa"
                    value={activeCurrency.code}
                    onChange={(e) => setCurrencyCode(e.target.value)}
                    className="rounded-xl bg-[#111827] border border-sky-500/25 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-sky-300 focus:border-[#0066FF] focus:outline-none cursor-pointer"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code} className="bg-[#0D1117] text-white">
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}

                {/* Saldo Disponible -> Abre modal de recarga desde $1.00 USD */}
                <button
                  type="button"
                  onClick={openTopupModal}
                  title="Recargar saldo desde $1.00 USD"
                  className="flex items-center gap-1.5 rounded-xl bg-[#111827] hover:bg-[#161E31] border border-sky-500/30 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white transition"
                >
                  <Wallet className="h-3.5 w-3.5 text-sky-400" />
                  <span className="text-sky-300">
                    {formatMoney(walletBalanceUsd, activeCurrency)}
                  </span>
                  <span className="flex h-4 w-4 items-center justify-center rounded-md bg-[#0066FF] text-white">
                    <Plus className="h-3 w-3" />
                  </span>
                </button>

                {/* Campana de Notificaciones */}
                <Link
                  href="/notificaciones"
                  aria-label="Notificaciones y preferencias Push"
                  className="relative rounded-xl bg-[#111827] border border-sky-500/25 p-2 text-slate-200 hover:border-[#0066FF] hover:text-white transition"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0066FF] px-1 text-[10px] font-extrabold text-white shadow">
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </Link>

                {isAdmin && (
                  <Link
                    href="/admin"
                    className="hidden md:inline-flex items-center gap-1 rounded-xl bg-amber-500/15 border border-amber-400/40 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition"
                  >
                    <Shield className="h-3.5 w-3.5" /> Admin
                  </Link>
                )}
                <Link
                  href="/perfil"
                  className="flex items-center gap-2 rounded-xl bg-[#111827] border border-sky-500/30 px-2.5 py-1.5 text-xs font-semibold text-white hover:border-[#0066FF] transition"
                >
                  <User className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden md:inline max-w-[100px] truncate">
                    {profile.nickname || profile.full_name.split(" ")[0]}
                  </span>
                </Link>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/registro"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-[#111827] hover:border-sky-400 px-3 py-1.5 text-xs font-bold text-slate-200 transition"
                >
                  Registrarse
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-3 py-1.5 text-xs font-bold text-white"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Iniciar Sesión</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Drawer Lateral Izquierdo */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="flex h-full w-72 sm:w-80 flex-col justify-between bg-[#0D1117] border-r border-sky-500/25 p-5 overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  {branding.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={branding.logo_url}
                      alt={branding.store_name}
                      className="h-7 w-7 rounded-lg object-contain"
                    />
                  ) : (
                    <Sparkles className="h-5 w-5 text-sky-400" />
                  )}
                  <span className="font-black tracking-wide text-white">
                    {branding.store_name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between rounded-xl bg-amber-500/15 border border-amber-400/40 px-3.5 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition"
                >
                  <span className="flex items-center gap-2">
                    <Shield className="h-4 w-4" /> Panel de Administración
                  </span>
                  <span>→</span>
                </Link>
              )}

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                        active
                          ? "bg-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                          : "text-slate-300 hover:bg-[#161E31] hover:text-white"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {/* Separador Legal */}
              <div className="pt-3 border-t border-slate-800 space-y-1">
                <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
                  Documentos Legales
                </p>
                {legalItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs text-slate-400 hover:bg-[#161E31] hover:text-slate-200 transition"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800">
              {profile && !profile.is_guest ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-950/60 transition"
                >
                  <LogOut className="h-4 w-4" /> Cerrar Sesión
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-xl alv-glow-btn py-2.5 text-center text-xs font-bold text-white"
                  >
                    Iniciar Sesión
                  </Link>
                  <Link
                    href="/registro"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-xl border border-slate-700 py-2.5 text-center text-xs font-bold text-slate-200 hover:bg-slate-800"
                  >
                    Registrarse
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
