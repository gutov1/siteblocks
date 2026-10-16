import type { FontPreset, SiteTheme } from "./types.js";

export const DEFAULT_THEME: SiteTheme = {
  primary: "#3b5bdb",
  text: "#1c2430",
  background: "#ffffff",
  surface: "#f4f6fa",
  font: "system",
  radius: 12,
  spacing: "normal",
};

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

/** Контрастность по WCAG 2.1; FR4-3 требует не менее 4,5:1 для текста. */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}
