import type { FontPreset, SiteTheme } from "./types.js";

export const DEFAULT_THEME: SiteTheme = {
  primary: "#0773f2",
  text: "#0f172a",
  background: "#ffffff",
  surface: "#f8fafc",
  font: "system",
  radius: 12,
  spacing: "normal",
};

export interface ColorPalette {
  id: string;
  name: string;
  primary: string;
  text: string;
  background: string;
  surface: string;
}

/**
 * Готовые гармоничные бизнес-палитры в 1 клик (кофейня, шоурум одежды, эко, темная тема и т.д.).
 */
export const COLOR_PALETTES: readonly ColorPalette[] = [
  {
    id: "craftum-blue",
    name: "Технологичный синий",
    primary: "#0773f2",
    text: "#0f172a",
    background: "#ffffff",
    surface: "#f8fafc",
  },
  {
    id: "coffee-warm",
    name: "Кофейня и выпечка (Bean & Bloom)",
    primary: "#8a5a3c",
    text: "#2b2118",
    background: "#faf6f0",
    surface: "#f3ebdf",
  },
  {
    id: "fashion-minimal",
    name: "Шоурум одежды (FORMA)",
    primary: "#18181b",
    text: "#09090b",
    background: "#ffffff",
    surface: "#f4f4f5",
  },
  {
    id: "nature-green",
    name: "Эко и цветы (FLORA)",
    primary: "#16a34a",
    text: "#14532d",
    background: "#f0fdf4",
    surface: "#dcfce7",
  },
  {
    id: "dark-luxury",
    name: "Премиум темная тема",
    primary: "#eab308",
    text: "#f8fafc",
    background: "#09090b",
    surface: "#18181b",
  },
  {
    id: "rose-beauty",
    name: "Салон красоты и спа",
    primary: "#db2777",
    text: "#2e1065",
    background: "#fff1f2",
    surface: "#ffe4e6",
  },
  {
    id: "warm-bistro",
    name: "Ресторан и пицца (Gusto)",
    primary: "#ea580c",
    text: "#1c1917",
    background: "#fffbeb",
    surface: "#fef3c7",
  },
  {
    id: "nordic-slate",
    name: "Скандинавский сланец",
    primary: "#0284c7",
    text: "#1e293b",
    background: "#f8fafc",
    surface: "#e2e8f0",
  },
];

/** Набор быстрых популярных оттенков для быстрого выбора */
export const COLOR_SWATCHES = [
  "#0773f2",
  "#8a5a3c",
  "#18181b",
  "#16a34a",
  "#db2777",
  "#ea580c",
  "#6366f1",
  "#0d9488",
  "#eab308",
  "#2b2118",
  "#0f172a",
  "#ffffff",
  "#faf6f0",
  "#f8fafc",
  "#f4f4f5",
  "#09090b",
];

/** Системные наборы шрифтов: экспортированный сайт не зависит от внешних серверов (FR9-3). */
export const FONT_STACKS: Record<FontPreset, { label: string; stack: string }> = {
  system: { label: "Системный", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
  humanist: { label: "Гуманистический", stack: '"Segoe UI", Candara, "Trebuchet MS", "Helvetica Neue", sans-serif' },
  geometric: { label: "Геометрический", stack: 'Avenir, Montserrat, Futura, "Century Gothic", sans-serif' },
  serif: { label: "С засечками", stack: 'Georgia, "Times New Roman", "PT Serif", serif' },
};

const SPACING = { compact: "48px", normal: "80px", airy: "120px" } as const;

export function normalizeTheme(raw: unknown): SiteTheme {
  const t = (raw && typeof raw === "object" ? raw : {}) as Partial<SiteTheme>;
  const color = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  return {
    primary: color(t.primary, DEFAULT_THEME.primary),
    text: color(t.text, DEFAULT_THEME.text),
    background: color(t.background, DEFAULT_THEME.background),
    surface: color(t.surface, DEFAULT_THEME.surface),
    font: t.font && t.font in FONT_STACKS ? t.font : DEFAULT_THEME.font,
    radius: typeof t.radius === "number" && t.radius >= 0 && t.radius <= 32 ? t.radius : DEFAULT_THEME.radius,
    spacing: t.spacing && t.spacing in SPACING ? t.spacing : DEFAULT_THEME.spacing,
  };
}

/** CSS-переменные темы в виде объекта (удобно для привязки [style] в Angular). */
export function themeVars(theme: SiteTheme): Record<string, string> {
  return {
    "--sb-primary": theme.primary,
    "--sb-text": theme.text,
    "--sb-bg": theme.background,
    "--sb-surface": theme.surface,
    "--sb-radius": `${theme.radius}px`,
    "--sb-section": SPACING[theme.spacing],
    "--sb-font": FONT_STACKS[theme.font].stack,
  };
}

/** CSS-переменные темы. Все блоки берут цвета, шрифт и отступы только отсюда. */
export function themeCss(theme: SiteTheme): string {
  const vars = Object.entries(themeVars(theme))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  return `.sb-site{${vars}}`;
}

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Коэффициент контраста между двумя цветами по формуле WCAG 2.1 (от 1 до 21). */
export function contrastRatio(c1: string, c2: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(c1) || !/^#[0-9a-f]{6}$/i.test(c2)) return 21;
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  const [bright, dark] = l1 > l2 ? [l1, l2] : [l2, l1];
  return Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
}
