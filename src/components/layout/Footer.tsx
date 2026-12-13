"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Zap, ExternalLink } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export function Footer() {
  const { branding, socialLinks, paymentMethods } = useApp();

  return (
    <footer className="mt-auto border-t border-sky-500/20 bg-[#090B10]/65 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Columna 1: Marca */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl alv-glow-btn font-black text-white text-xs">
                ALV
              </div>
              <span className="text-base font-black text-white">{branding.store_name}</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {branding.footer_description}
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
              <Zap className="h-3.5 w-3.5" /> Acreditación automática con Binance Pay
            </div>
          </div>

          {/* Columna 2: Navegación */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Navegación Rápida
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>
                <Link href="/tienda" className="hover:text-white transition">
                  Catálogo de Tienda
                </Link>
              </li>
              <li>
                <Link href="/likes" className="hover:text-white transition">
                  Likes Free Fire
                </Link>
              </li>
              <li>
                <Link href="/comunidad" className="hover:text-white transition">
                  Comunidad y Feed
                </Link>
              </li>
              <li>
                <Link href="/perfil" className="hover:text-white transition">
                  Mi Perfil y Billetera
                </Link>
              </li>
              <li>
                <Link href="/soporte" className="hover:text-white transition">
                  Soporte en Tiempo Real
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 3: Legal */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Centro Legal y Seguridad
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>
                <Link href="/legal/terminos" className="hover:text-white transition">
                  Términos y Condiciones
                </Link>
              </li>
              <li>
                <Link href="/legal/privacidad" className="hover:text-white transition">
                  Términos de Privacidad
                </Link>
              </li>
              <li>
                <Link href="/legal/reembolsos" className="hover:text-white transition">
                  Política de Reembolsos
                </Link>
              </li>
              <li>
                <Link href="/notificaciones" className="hover:text-white transition">
                  Configurar Alertas Push
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 4: Redes Sociales Oficiales y Métodos de Pago */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Redes Oficiales
            </h4>
            {socialLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {socialLinks.map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] border border-slate-800 hover:border-sky-500/50 px-3 py-1.5 text-xs text-slate-200 transition"
                  >
                    {s.icon_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.icon_url} alt={s.label} className="h-4 w-4 rounded object-contain" />
                    )}
                    <span>{s.label}</span>
                    <ExternalLink className="h-3 w-3 text-slate-500" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Canales oficiales disponibles en nuestro módulo de Soporte.
              </p>
            )}

            <div className="pt-2">
              <p className="text-[11px] font-semibold text-slate-400 mb-1.5">
                Métodos de Pago Aceptados
              </p>
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-md bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  Binance Pay 24/7
                </span>
                <span className="rounded-md bg-sky-500/15 border border-sky-400/30 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                  Billetera ALV
                </span>
                {paymentMethods
                  .filter((m) => m.kind === "manual")
                  .slice(0, 4)
                  .map((m) => (
                    <span
                      key={m.id}
                      className="rounded-md bg-[#111827] border border-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
                    >
                      {m.name}
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-800/80 pt-6 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} {branding.store_name}. Todos los derechos reservados.
          </p>
          <p className="flex items-center gap-1.5 text-slate-400">
            <ShieldCheck className="h-4 w-4 text-sky-400" /> Pagos cifrados y protección transaccional
          </p>
        </div>
      </div>
    </footer>
  );
}
