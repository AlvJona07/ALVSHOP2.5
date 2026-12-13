"use client";

import React from "react";
import { motion } from "framer-motion";

/**
 * Capa 3 (z-index: 30, pointer-events: none):
 * Trineo de Santa con renos y estela mágica cruzando de izquierda a derecha
 * cada ~10 segundos de pausa (sin bloquear clics ni saturar la vista).
 */
export function SantaSleighLayer() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-x-0 top-20 sm:top-24 z-30 h-24 overflow-hidden"
    >
      <motion.div
        initial={{ x: "-260px", opacity: 0 }}
        animate={{
          x: ["-260px", "110vw"],
          y: [0, -10, 4, -8, 2],
          opacity: [0, 0.85, 0.85, 0.85, 0],
        }}
        transition={{
          duration: 9,
          repeat: Infinity,
          repeatDelay: 10,
          ease: "linear",
        }}
        className="w-44 sm:w-56 drop-shadow-[0_6px_18px_rgba(56,189,248,0.4)]"
      >
        <svg
          viewBox="0 0 260 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto"
        >
          <defs>
            <linearGradient id="alv-trail" x1="0" y1="38" x2="90" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
              <stop offset="65%" stopColor="#BAE6FD" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.7" />
            </linearGradient>
          </defs>

          {/* Estela mágica de polvo estelar */}
          <path
            d="M4 44 Q 44 34 86 42"
            stroke="url(#alv-trail)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
          <circle cx="24" cy="37" r="1.4" fill="#BAE6FD" opacity="0.7" />
          <circle cx="48" cy="46" r="1.8" fill="#FBBF24" opacity="0.75" />
          <circle cx="68" cy="36" r="1.3" fill="#FFFFFF" opacity="0.8" />

          {/* Trineo de Santa */}
          <g transform="translate(76, 18)">
            {/* Patines dorados */}
            <path
              d="M4 34 H54 C60 34 64 30 65 25"
              stroke="#FBBF24"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line x1="16" y1="27" x2="16" y2="34" stroke="#FBBF24" strokeWidth="2" />
            <line x1="42" y1="27" x2="42" y2="34" stroke="#FBBF24" strokeWidth="2" />

            {/* Cuerpo rojo del trineo */}
            <path
              d="M8 14 C8 25 14 28 28 28 H48 C54 28 58 22 57 16 L46 18 C42 22 26 22 22 14 Z"
              fill="#DC2626"
              stroke="#FCA5A5"
              strokeWidth="1"
            />
            {/* Saco de regalos */}
            <circle cx="22" cy="14" r="7" fill="#0EA5E9" opacity="0.9" />
            <rect x="26" y="10" width="7" height="7" rx="1.5" fill="#FBBF24" />

            {/* Silueta de Santa */}
            <circle cx="38" cy="11" r="4.5" fill="#FEE2E2" />
            <path d="M33 9 C35 3 41 3 44 9 Z" fill="#EF4444" />
            <circle cx="33" cy="6" r="1.6" fill="#FFFFFF" />
            <path d="M34 14 C36 19 42 19 44 14 Z" fill="#FFFFFF" />
          </g>

          {/* Riendas luminosas hacia los renos */}
          <path
            d="M132 34 Q 160 40 186 33 M132 36 Q 178 44 226 32"
            stroke="#BAE6FD"
            strokeWidth="1"
            opacity="0.65"
          />

          {/* Reno 1 (atrás) */}
          <g transform="translate(166, 22)">
            <ellipse cx="16" cy="16" rx="10" ry="5" fill="#92400E" />
            <circle cx="26" cy="10" r="3.8" fill="#B45309" />
            {/* Astas */}
            <path d="M25 6 L23 1 M27 6 L30 1" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
            {/* Patas galopando */}
            <path d="M10 20 L4 27 M14 20 L12 28 M21 20 L25 27 M24 19 L30 24" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* Reno 2 (Rodolfo al frente con nariz roja brillante) */}
          <g transform="translate(208, 18)">
            <ellipse cx="16" cy="16" rx="10.5" ry="5.2" fill="#B45309" />
            <circle cx="27" cy="10" r="4" fill="#D97706" />
            {/* Astas */}
            <path d="M26 6 L24 0 M28 6 L32 1" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
            {/* Nariz roja brillante */}
            <circle cx="31.5" cy="10.5" r="2.2" fill="#EF4444" />
            <circle cx="31.5" cy="10.5" r="4.2" fill="#EF4444" opacity="0.35" />
            {/* Patas galopando */}
            <path d="M10 20 L4 27 M14 20 L12 28 M21 20 L26 27 M24 19 L31 24" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
