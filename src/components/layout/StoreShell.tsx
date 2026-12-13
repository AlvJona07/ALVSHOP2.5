"use client";

import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { NorthPoleBackdrop } from "@/components/layout/NorthPoleBackdrop";
import { ChristmasSnow } from "@/components/layout/ChristmasSnow";
import { CornerOrnaments } from "@/components/layout/CornerOrnaments";
import { SantaSleighLayer } from "@/components/layout/SantaSleighLayer";
import { WalletTopupModal } from "@/components/store/WalletTopupModal";
import { useApp } from "@/components/providers/AppProvider";
import { Wrench } from "lucide-react";
import Link from "next/link";

export function StoreShell({ children }: { children: React.ReactNode }) {
  const { branding, profile } = useApp();
  const isAdmin =
    profile &&
    !profile.is_guest &&
    (profile.role === "admin_principal" || profile.role === "admin_secundario");

  if (branding.maintenance_mode && !isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center bg-[#090B10]">
        <div className="max-w-md alv-card rounded-2xl p-8 space-y-4">
          <Wrench className="h-12 w-12 text-sky-400 mx-auto" />
          <h1 className="text-2xl font-black text-white">{branding.store_name} en mantenimiento</h1>
          <p className="text-sm text-slate-400">
            Estamos aplicando mejoras a la plataforma. Volveremos a estar en línea en breve.
          </p>
          <Link
            href="/login"
            className="inline-block rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            Acceso Administrativo
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Capa 1 (z-0): Fondo Polo Norte + bastones de caramelo */}
      <NorthPoleBackdrop />
      {/* Capa 2 (z-20): Puntos de nieve rápidos + copos ❄ con balanceo */}
      <ChristmasSnow />
      {/* Capa 4 (z-25): Adornos navideños en esquinas debajo del Navbar (top-16) */}
      <CornerOrnaments />
      {/* Capa 3 (z-30): Trineo de Santa cruzando periódicamente */}
      <SantaSleighLayer />

      <Navbar />
      <main className="relative z-[5] flex-1">{children}</main>
      <div className="relative z-[5]">
        <Footer />
      </div>
      <FloatingWhatsApp />
      <WalletTopupModal />
    </div>
  );
}
