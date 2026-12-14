export interface StoreFontOption {
  name: string;
  label: string;
  styleTag: string;
  googleParam: string;
  cssFamily: string;
}

export const STORE_FONTS: StoreFontOption[] = [
  {
    name: "Inter",
    label: "Inter",
    styleTag: "Moderna y limpia (Predeterminada)",
    googleParam: "Inter:wght@400;600;700;900",
    cssFamily: "'Inter', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Poppins",
    label: "Poppins",
    styleTag: "Geométrica y amigable",
    googleParam: "Poppins:wght@400;600;700;900",
    cssFamily: "'Poppins', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Montserrat",
    label: "Montserrat",
    styleTag: "Elegante y llamativa",
    googleParam: "Montserrat:wght@400;600;700;900",
    cssFamily: "'Montserrat', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Orbitron",
    label: "Orbitron",
    styleTag: "Gamer / Cyber Futurista",
    googleParam: "Orbitron:wght@500;700;900",
    cssFamily: "'Orbitron', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Rajdhani",
    label: "Rajdhani",
    styleTag: "Esports / Tecnológica",
    googleParam: "Rajdhani:wght@500;600;700",
    cssFamily: "'Rajdhani', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Bebas Neue",
    label: "Bebas Neue",
    styleTag: "Títulos de alto impacto",
    googleParam: "Bebas+Neue&display=swap",
    cssFamily: "'Bebas Neue', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Oswald",
    label: "Oswald",
    styleTag: "Condensada y fuerte",
    googleParam: "Oswald:wght@400;600;700",
    cssFamily: "'Oswald', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Space Grotesk",
    label: "Space Grotesk",
    styleTag: "Moderna digital",
    googleParam: "Space+Grotesk:wght@400;600;700",
    cssFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif",
  },
  {
    name: "Playfair Display",
    label: "Playfair Display",
    styleTag: "Clásica / Premium",
    googleParam: "Playfair+Display:wght@500;700;900",
    cssFamily: "'Playfair Display', Georgia, serif",
  },
  {
    name: "JetBrains Mono",
    label: "JetBrains Mono",
    styleTag: "Monoespaciada / Digital",
    googleParam: "JetBrains+Mono:wght@400;600;700",
    cssFamily: "'JetBrains Mono', ui-monospace, monospace",
  },
];

export const ALLOWED_FONT_NAMES = new Set(STORE_FONTS.map((f) => f.name));

export function normalizeFontName(name?: string | null, fallback = "Inter"): string {
  if (!name) return fallback;
  const clean = name.trim();
  return ALLOWED_FONT_NAMES.has(clean) ? clean : fallback;
}

export function getFontCss(name?: string | null): string | undefined {
  if (!name) return undefined;
  const found = STORE_FONTS.find((f) => f.name === name);
  return found?.cssFamily;
}

export function buildGoogleFontsHref(fontNames?: string[]): string {
  const list =
    fontNames && fontNames.length > 0
      ? STORE_FONTS.filter((f) => fontNames.includes(f.name))
      : STORE_FONTS;

  if (list.length === 0) return "";
  const families = list
    .map((f) => `family=${f.googleParam.replace(/&display=swap$/, "")}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}
