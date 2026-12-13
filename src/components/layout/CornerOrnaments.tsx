"use client";

import React from "react";

function CornerClusterSvg({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <svg
      viewBox="0 0 180 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-24 sm:w-32 md:w-36 h-auto ${mirrored ? "-scale-x-100" : ""}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="alv-bauble-blue" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </radialGradient>
        <radialGradient id="alv-bauble-red" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#FECACA" />
          <stop offset="45%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#991B1B" />
        </radialGradient>
        <radialGradient id="alv-bauble-gold" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
      </defs>

      {/* Ramas de pino en esquina superior */}
      <path
        d="M0 0 C40 4 90 12 152 2 C110 24 68 32 16 28 C10 56 8 84 0 108 Z"
        fill="#0F3D2E"
        opacity="0.88"
      />
      <path
        d="M0 0 C32 12 68 18 124 10 C86 30 48 40 6 44 Z"
        fill="#155E45"
        opacity="0.85"
      />
      {/* Escarcha nevada sobre las ramas */}
      <path
        d="M14 14 Q 58 22 118 10"
        stroke="#BAE6FD"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Lucecitas cálidas e hielo */}
      <circle cx="38" cy="18" r="2.6" fill="#FBBF24" className="alv-twinkle" />
      <circle cx="76" cy="16" r="2.4" fill="#38BDF8" className="alv-twinkle" />
      <circle cx="114" cy="11" r="2.3" fill="#F8FAFC" className="alv-twinkle" />

      {/* Esfera 1 (azul ciber, colgando suave) */}
      <g className="alv-sway">
        <line x1="34" y1="22" x2="34" y2="74" stroke="#94A3B8" strokeWidth="1.2" opacity="0.7" />
        <rect x="30" y="72" width="8" height="4" rx="1" fill="#CBD5E1" />
        <circle cx="34" cy="88" r="13" fill="url(#alv-bauble-blue)" />
        <circle cx="29" cy="83" r="3" fill="#FFFFFF" opacity="0.55" />
      </g>

      {/* Esfera 2 (roja festiva, colgando más corta) */}
      <g className="alv-sway-delay">
        <line x1="74" y1="18" x2="74" y2="54" stroke="#94A3B8" strokeWidth="1.2" opacity="0.7" />
        <rect x="70.5" y="52" width="7" height="3.5" rx="1" fill="#FDE68A" />
        <circle cx="74" cy="65" r="10.5" fill="url(#alv-bauble-red)" />
        <circle cx="70" cy="61" r="2.4" fill="#FFFFFF" opacity="0.5" />
      </g>

      {/* Esfera 3 (dorada pequeña) */}
      <g className="alv-sway">
        <line x1="112" y1="12" x2="112" y2="38" stroke="#94A3B8" strokeWidth="1" opacity="0.65" />
        <circle cx="112" cy="46" r="7.5" fill="url(#alv-bauble-gold)" />
        <circle cx="109.5" cy="43.5" r="1.8" fill="#FFFFFF" opacity="0.6" />
      </g>
    </svg>
  );
}

/**
 * Capa 4 (z-index: 25, pointer-events: none):
 * Adornos navideños (ramas de pino, esferas y luces) anclados en top-16 (debajo de la Navbar
 * de 64px) para no cubrir nunca el Menú, Saldo ($0.00 USDT), Admin ni Perfil.
 */
export function CornerOrnaments() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-x-0 top-16 z-[25] flex items-start justify-between overflow-hidden"
    >
      <div className="opacity-70 sm:opacity-85 drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)]">
        <CornerClusterSvg />
      </div>
      <div className="opacity-70 sm:opacity-85 drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)]">
        <CornerClusterSvg mirrored />
      </div>
    </div>
  );
}
