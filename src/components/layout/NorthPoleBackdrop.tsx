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
          <path d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z" />
        </clipPath>
        <linearGradient id="alv-cane-base" x1="28" y1="12" x2="88" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>

      <path
        d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z"
        fill="url(#alv-cane-base)"
      />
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
            />
          ))}
        </g>
      </g>
      <path
        d="M32 172 V54 C32 24 54 12 72 22 C86 30 88 49 78 62 C73 69 63 66 64 56 C66 48 63 40 55 40 C48 40 46 46 46 56 V172 C46 177 32 177 32 172 Z"
        stroke="rgba(224,242,254,0.75)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Capa 1 (z-index: 0, pointer-events: none):
 * Escenario completo del Polo Norte nocturno: cielo ártico, aurora boreal azul-hielo/esmeralda,
 * luna polar luminosa, montañas nevadas, bosque de pinos nevados, aldea iluminada y bastones de caramelo.
 */
export function NorthPoleBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Cielo nocturno del Polo Norte */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 90% 55% at 50% 0%, rgba(14, 165, 233, 0.34) 0%, rgba(29, 78, 216, 0.22) 35%, rgba(9, 13, 24, 0.96) 78%), linear-gradient(180deg, #061229 0%, #091326 45%, #0B1933 85%, #11264A 100%)",
        }}
      />

      {/* Aurora Boreal polar (ondas luminosas en el cielo superior) */}
      <div
        className="absolute -top-16 left-[10%] h-80 w-[80vw] rounded-full blur-3xl opacity-45"
        style={{
          background:
            "linear-gradient(105deg, rgba(16,185,129,0.22) 0%, rgba(56,189,248,0.38) 42%, rgba(0,102,255,0.32) 72%, rgba(167,139,250,0.18) 100%)",
        }}
      />

      {/* Luna polar brillante con halo invernal */}
      <div className="absolute top-24 right-8 sm:right-16 h-16 w-16 sm:h-24 sm:w-24 rounded-full bg-gradient-to-br from-white via-sky-100 to-sky-200 opacity-85 shadow-[0_0_60px_18px_rgba(186,230,253,0.45)]" />

      {/* Estrellas árticas */}
      <svg
        className="absolute inset-x-0 top-14 h-72 w-full opacity-75"
        viewBox="0 0 1200 280"
        preserveAspectRatio="none"
      >
        {[
          [60, 40, 1.8],
          [145, 95, 1.3],
          [235, 32, 2.0],
          [340, 118, 1.4],
          [440, 52, 1.7],
          [540, 26, 2.1],
          [645, 88, 1.3],
          [740, 44, 1.9],
          [855, 102, 1.5],
          [960, 38, 1.7],
          [1045, 86, 1.4],
          [1135, 48, 2.0],
          [190, 168, 1.2],
          [495, 152, 1.4],
          [805, 165, 1.3],
        ].map(([cx, cy, r], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={r}
            fill="#F0F9FF"
            className={idx % 2 === 0 ? "alv-twinkle" : ""}
            opacity={0.55 + (idx % 4) * 0.12}
          />
        ))}
      </svg>

      {/* Paisaje del Polo Norte: montañas árticas, bosque de pinos nevados, cabaña iluminada y suelo nevado */}
      <svg
        className="absolute bottom-0 inset-x-0 w-full h-44 sm:h-60 md:h-72 opacity-85"
        viewBox="0 0 1440 280"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="alv-np-mountain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0B1933" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="alv-np-snow-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#0F2344" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="alv-np-snow-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#091326" stopOpacity="0.96" />
          </linearGradient>
        </defs>

        {/* Montañas nevadas lejanas */}
        <path
          d="M0 210 L170 95 L320 185 L490 78 L680 190 L890 88 L1080 185 L1260 105 L1440 195 L1440 280 L0 280 Z"
          fill="url(#alv-np-mountain)"
        />
        {/* Cumbres nevadas brillantes */}
        <path
          d="M170 95 L138 128 L170 118 L202 128 Z M490 78 L452 118 L490 106 L528 118 Z M890 88 L856 124 L890 114 L924 124 Z M1260 105 L1230 136 L1260 128 L1292 136 Z"
          fill="#E0F2FE"
          opacity="0.45"
        />

        {/* Colina nevada media */}
        <path
          d="M0 205 Q 300 140 620 192 T 1240 175 T 1440 200 L1440 280 L0 280 Z"
          fill="url(#alv-np-snow-back)"
        />

        {/* Bosque de pinos nevados del Polo Norte */}
        {[
          [110, 195, 1.0],
          [155, 202, 0.8],
          [215, 192, 1.15],
          [380, 198, 0.85],
          [425, 190, 1.05],
          [1020, 192, 1.1],
          [1070, 200, 0.85],
          [1285, 194, 1.15],
          [1340, 202, 0.9],
        ].map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x}, ${y}) scale(${s})`}>
            <polygon points="0,-54 -18,-18 18,-18" fill="#0C2D3E" />
            <polygon points="0,-36 -22,4 22,4" fill="#0F3B4C" />
            <polygon points="0,-16 -26,24 26,24" fill="#0B2A3A" />
            {/* Nieve sobre las puntas del pino */}
            <polygon points="0,-54 -8,-38 8,-38" fill="#E0F2FE" opacity="0.7" />
            <polygon points="0,-36 -10,-22 10,-22" fill="#BAE6FD" opacity="0.5" />
          </g>
        ))}

        {/* Iglú Polar de bloques de hielo con entrada iluminada + Poste Polo Norte */}
        <g transform="translate(1125, 172)">
          {/* Poste Polo Norte */}
          <rect x="-26" y="4" width="5" height="44" rx="2" fill="#E0F2FE" />
          <path d="M-26 10 L-21 15 M-26 20 L-21 25 M-26 30 L-21 35 M-26 40 L-21 45" stroke="#EF4444" strokeWidth="2.5" />
          <circle cx="-23.5" cy="3" r="4.5" fill="#FBBF24" />
          <rect x="-44" y="12" width="38" height="10" rx="2" fill="#DC2626" stroke="#FEF08A" strokeWidth="0.8" transform="rotate(-7 -25 17)" />

          {/* Cúpula del Iglú */}
          <path
            d="M4 48 C4 12 30 -2 54 -2 C78 -2 104 12 104 48 Z"
            fill="#E0F2FE"
            fillOpacity="0.88"
            stroke="#BAE6FD"
            strokeWidth="1.5"
          />
          {/* Sombra hielo lateral del iglú */}
          <path
            d="M54 -2 C78 -2 104 12 104 48 L72 48 C72 20 64 4 54 -2 Z"
            fill="#7DD3FC"
            fillOpacity="0.32"
          />
          {/* Líneas de bloques de hielo curvos */}
          <path d="M12 34 Q 54 28 96 34" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" fill="none" />
          <path d="M18 20 Q 54 14 90 20" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" fill="none" />
          <path d="M30 8 Q 54 4 78 8" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" fill="none" />
          <line x1="36" y1="20" x2="32" y2="33" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.1" />
          <line x1="56" y1="16" x2="56" y2="30" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.1" />
          <line x1="76" y1="19" x2="80" y2="33" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.1" />
          <line x1="46" y1="6" x2="44" y2="17" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.1" />
          <line x1="66" y1="6" x2="68" y2="17" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.1" />

          {/* Túnel de entrada del iglú con luz cálida interior */}
          <path
            d="M32 48 C32 30 42 23 54 23 C66 23 76 30 76 48 Z"
            fill="#BAE6FD"
            stroke="#E0F2FE"
            strokeWidth="1.5"
          />
          <path
            d="M39 48 C39 34 45 29 54 29 C63 29 69 34 69 48 Z"
            fill="#F59E0B"
            fillOpacity="0.88"
          />
          <path
            d="M44 48 C44 38 48 34 54 34 C60 34 64 38 64 48 Z"
            fill="#FEF08A"
            fillOpacity="0.92"
          />
        </g>

        {/* Colina nevada frontal */}
        <path
          d="M0 232 Q 360 190 760 228 T 1440 218 L1440 280 L0 280 Z"
          fill="url(#alv-np-snow-front)"
        />
      </svg>

      {/* Bastón de caramelo esquina inferior izquierda */}
      <div className="absolute -bottom-4 left-2 sm:left-5 w-16 sm:w-22 md:w-28 -rotate-12 opacity-65 sm:opacity-80 drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]">
        <CandyCaneSvg className="w-full h-auto" />
      </div>

      {/* Bastón de caramelo esquina inferior derecha (espejado) */}
      <div className="absolute -bottom-4 right-2 sm:right-5 w-16 sm:w-22 md:w-28 rotate-12 -scale-x-100 opacity-55 sm:opacity-75 drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]">
        <CandyCaneSvg className="w-full h-auto" />
      </div>
    </div>
  );
}
