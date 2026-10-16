import type { RenderContext } from "./types.js";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Экранирует пользовательский текст: в сгенерированный код не может попасть чужой HTML (SEC-4). */
export function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** Пропускает только безопасные адреса ссылок и изображений. */
export function safeUrl(value: unknown, fallback = "#"): string {
  const url = String(value ?? "").trim();
  if (!url) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(url)) return esc(url);
  return fallback;
}

/** Переводы строк в тексте становятся <br>. */
export function multiline(value: unknown): string {
  return esc(value).replace(/\r?\n/g, "<br>");
}

export function str(props: Record<string, unknown>, key: string): string {
  const v = props[key];
  return typeof v === "string" ? v : "";
}

export function list(props: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const v = props[key];
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [];
}

/**
 * Текстовый элемент. В режиме редактора получает атрибут data-sb-field — по нему холст
 * включает редактирование текста прямо в блоке (FR3-3). В опубликованном коде атрибута нет.
 */
export function text(
  ctx: RenderContext,
  tag: string,
  field: string,
  value: unknown,
  attrs = "",
  opts: { multiline?: boolean } = {},
): string {
  const content = opts.multiline ? multiline(value) : esc(value);
  const editAttr = ctx.mode === "editor" ? ` data-sb-field="${esc(field)}"` : "";
  return `<${tag}${attrs ? " " + attrs : ""}${editAttr}>${content}</${tag}>`;
}
