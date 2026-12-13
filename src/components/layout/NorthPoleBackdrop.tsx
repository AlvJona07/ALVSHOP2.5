"use client";

import React from "react";

function CandyCaneSvg({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="alv-cane-clip">
          <path
            d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z"
          />
        </clipPath>
        <linearGradient id="alv-cane-base" x1="28" y1="12" x2="88" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id="alv-cane-gloss" x1="30" y1="0" x2="48" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Cuerpo base blanco nieve */}
      <path
        d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z"
        fill="url(#alv-cane-base)"
      />

      {/* Franjas rojas festivas */}
      <g clipPath="url(#alv-cane-clip)">
        <g transform="rotate(-32 48 90)">
          {Array.from({ length: 14 }).map((_, i) => (
            <rect
              key={i}
              x="-30"
              y={-20 + i * 20}
              width="170"
              height="9"
              fill={i % 2 === 0 ? "#DC2626" : "#EF4444"}
              opacity="0.92"
            />
          ))}
        </g>
        {/* Brillo lateral hielo */}
        <rect x="33" y="14" width="6" height="164" fill="url(#alv-cane-gloss)" />
      </g>

      {/* Borde sutil para profundidad */}
      <path
        d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z"
        stroke="rgba(186,230,253,0.45)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

/**
 * Capa 1 (z-index: 0, pointer-events: none):
 * Fondo nocturno Polo Norte (degradados azules profundos + aurora hielo + horizonte nevado)
 * con bastones de caramelo inclinados en las esquinas inferiores.
 */
export function NorthPoleBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Degradado nocturno polar sutil (combina con #090B10 sin quemar la vista) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 48% at 50% -8%, rgba(14, 165, 233, 0.22) 0%, rgba(0, 102, 255, 0.12) 38%, rgba(9, 11, 16, 0.96) 76%), linear-gradient(180deg, #070C18 0%, #090B10 55%, #0B1222 100%)",
        }}
      />

      {/* Destello aurora polar lateral suave */}
      <div
        className="absolute -top-24 left-1/4 h-72 w-[55vw] rounded-full blur-3xl opacity-30"
        style={{
          background:
            "linear-gradient(90deg, rgba(56,189,248,0.18) 0%, rgba(0,102,255,0.28) 45%, rgba(186,230,253,0.16) 100%)",
        }}
      />

      {/* Constelación tenue polar (SVG estático ligero) */}
      <svg
        className="absolute inset-x-0 top-16 h-64 w-full opacity-45"
        viewBox="0 0 1200 260"
        preserveAspectRatio="none"
      >
        {[
          [85, 38, 1.4],
          [190, 92, 1.1],
          [310, 44, 1.6],
          [440, 115, 1.0],
          [565, 34, 1.8],
          [690, 78, 1.2],
          [820, 40, 1.5],
          [945, 96, 1.1],
          [1070, 48, 1.7],
          [1140, 118, 1.2],
          [260, 155, 1.1],
          [755, 145, 1.3],
        ].map(([cx, cy, r], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={r}
            fill="#E0F2FE"
            className={idx % 3 === 0 ? "alv-twinkle" : ""}
            opacity={0.45 + (idx % 4) * 0.12}
          />
        ))}
      </svg>

      {/* Horizonte nevado del Polo Norte en el borde inferior */}
      <svg
        className="absolute bottom-0 inset-x-0 w-full h-28 sm:h-36 opacity-55"
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="alv-polar-hill-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#090B10" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="alv-polar-hill-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#090B10" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 120 Q 260 55 560 102 T 1140 88 T 1440 112 L 1440 160 L 0 160 Z"
          fill="url(#alv-polar-hill-back)"
        />
        <path
          d="M0 138 Q 340 94 720 126 T 1440 116 L 1440 160 L 0 160 Z"
          fill="url(#alv-polar-hill-front)"
        />
      </svg>

      {/* Bastón de caramelo esquina inferior izquierda */}
      <div className="absolute -bottom-5 left-1 sm:left-4 w-14 sm:w-20 md:w-24 -rotate-12 opacity-40 sm:opacity-55 drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]">
        <CandyCaneSvg className="w-full h-auto" />
      </div>

      {/* Bastón de caramelo esquina inferior derecha (espejado) */}
      <div className="absolute -bottom-5 right-1 sm:right-4 w-14 sm:w-20 md:w-24 rotate-12 -scale-x-100 opacity-35 sm:opacity-50 drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]">
        <CandyCaneSvg className="w-full h-auto" />
      </div>
    </div>
  );
}
