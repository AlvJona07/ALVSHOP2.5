"use client";

import React from "react";
import { motion } from "framer-motion";

/**
 * Capa 3 (z-index: 30, pointer-events: none):
 * Santa Claus en su trineo con renos y estela luminosa cruzando por el cielo
 * cada 10 segundos (sin tapar la Navbar ni bloquear clics).
 */
export function SantaSleighLayer() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-x-0 top-20 sm:top-24 z-30 h-28 overflow-hidden"
    >
      <motion.div
        initial={{ x: "-320px", opacity: 0 }}
        animate={{
          x: ["-320px", "108vw"],
          y: [0, -12, 4, -10, 2],
          opacity: [0, 1, 1, 1, 0],
        }}
        transition={{
          duration: 8.5,
          delay: 0.6,
          repeat: Infinity,
          repeatDelay: 10,
          ease: "linear",
        }}
        className="w-56 sm:w-72 md:w-80 drop-shadow-[0_0_20px_rgba(186,230,253,0.55)]"
      >
        <svg
          viewBox="0 0 280 82"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto"
        >
          <defs>
            <linearGradient id="alv-santa-trail" x1="0" y1="42" x2="96" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
              <stop offset="55%" stopColor="#BAE6FD" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Estela mágica brillante */}
          <path
            d="M4 48 Q 48 34 92 44"
            stroke="url(#alv-santa-trail)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray="5 5"
          />
          <circle cx="24" cy="40" r="2" fill="#BAE6FD" />
          <circle cx="46" cy="50" r="2.2" fill="#FBBF24" />
          <circle cx="68" cy="38" r="1.8" fill="#FFFFFF" />
          <circle cx="84" cy="48" r="1.6" fill="#38BDF8" />

          {/* Trineo de Santa Claus */}
          <g transform="translate(82, 18)">
            {/* Patines dorados luminosos */}
            <path
              d="M4 38 H58 C65 38 70 33 71 27"
              stroke="#FCD34D"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line x1="18" y1="30" x2="18" y2="38" stroke="#FCD34D" strokeWidth="2.4" />
            <line x1="46" y1="30" x2="46" y2="38" stroke="#FCD34D" strokeWidth="2.4" />

            {/* Cuerpo rojo brillante del trineo */}
            <path
              d="M8 14 C8 27 15 31 30 31 H52 C59 31 63 24 62 17 L50 19 C45 24 28 24 23 14 Z"
              fill="#EF4444"
              stroke="#FEF08A"
              strokeWidth="1.4"
            />

            {/* Saco de regalos */}
            <circle cx="23" cy="14" r="8" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="1" />
            <rect x="27" y="9" width="8" height="8" rx="1.5" fill="#FBBF24" />

            {/* Santa Claus (gorro rojo, pompón y barba blanca nítida) */}
            <circle cx="41" cy="12" r="5" fill="#FDE68A" />
            <path d="M35 10 C37 2 44 2 48 10 Z" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.9" />
            <circle cx="34.5" cy="7" r="2" fill="#FFFFFF" />
            <path d="M36 15 C38 22 45 22 47 15 Z" fill="#FFFFFF" />
            {/* Abrigo rojo de Santa */}
            <path d="M35 20 H48 V27 H35 Z" fill="#DC2626" />
          </g>

          {/* Riendas luminosas */}
          <path
            d="M142 36 Q 172 44 202 35 M142 38 Q 192 48 242 34"
            stroke="#E0F2FE"
            strokeWidth="1.4"
            opacity="0.85"
          />

          {/* Reno 1 (atrás, tonos cálidos con borde claro) */}
          <g transform="translate(178, 22)">
            <ellipse cx="17" cy="18" rx="11.5" ry="5.8" fill="#D97706" stroke="#FDE68A" strokeWidth="0.9" />
            <circle cx="28" cy="11" r="4.3" fill="#F59E0B" />
            <path d="M27 7 L25 1 M29 7 L33 1" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M10 23 L4 31 M15 23 L13 32 M22 23 L27 31 M25 22 L32 27" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Reno 2 (Rodolfo al frente con nariz roja brillante) */}
          <g transform="translate(224, 18)">
            <ellipse cx="17" cy="18" rx="12" ry="6" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1" />
            <circle cx="29" cy="11" r="4.5" fill="#FBBF24" />
            <path d="M28 7 L26 0 M30 7 L35 1" stroke="#FEF3C7" strokeWidth="1.6" strokeLinecap="round" />
            {/* Nariz roja brillante de Rodolfo */}
            <circle cx="34.5" cy="11.5" r="2.6" fill="#EF4444" />
            <circle cx="34.5" cy="11.5" r="5.5" fill="#EF4444" opacity="0.45" />
            <path d="M10 23 L4 31 M15 23 L13 32 M22 23 L27 31 M25 22 L33 27" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
