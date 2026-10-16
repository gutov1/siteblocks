import { esc } from "./html.js";
import { BLOCKS, getBlockDef, resolveProps } from "./registry.js";
import { themeCss } from "./theme.js";
import type { Block, RenderContext, SiteTheme } from "./types.js";

/**
 * Базовые стили сайта. Все селекторы ограничены классом .sb-site, поэтому на холсте
 * редактора они не влияют на интерфейс самой платформы.
 * container: sbsite — блоки подстраиваются под ширину контейнера (а не окна браузера),
 * благодаря этому переключатель «компьютер / планшет / смартфон» в редакторе показывает
 * ровно ту же раскладку, что будет на реальном устройстве (UC-5).
 */
export const BASE_CSS = `
.sb-site{container:sbsite/inline-size;font-family:var(--sb-font);color:var(--sb-text);background:var(--sb-bg);line-height:1.5;-webkit-font-smoothing:antialiased;font-size:16px}
.sb-site *,.sb-site *::before,.sb-site *::after{box-sizing:border-box}
.sb-site h1,.sb-site h2,.sb-site h3,.sb-site p,.sb-site figure,.sb-site blockquote{margin:0}
.sb-site img{max-width:100%}
.sb-site a{color:var(--sb-primary)}
.sb-site .sb-wrap{max-width:1140px;margin:0 auto;padding:0 24px}
.sb-site .sb-h2{font-size:clamp(26px,3.5vw,38px);line-height:1.2;margin-bottom:32px}
.sb-site .sb-btn{display:inline-block;padding:14px 28px;border-radius:var(--sb-radius);font:inherit;font-weight:600;text-decoration:none;border:0;cursor:pointer}
.sb-site .sb-btn-primary{background:var(--sb-primary);color:#fff}
@container sbsite (max-width:767px){.sb-site .sb-wrap{padding:0 16px}.sb-site .sb-hide-mobile{display:none!important}}
@container sbsite (min-width:768px){.sb-site .sb-hide-desktop{display:none!important}}`;

/** Полный CSS сайта: переменные темы + базовые стили + стили использованных типов блоков. */
export function siteCss(theme: SiteTheme, blocks?: Block[]): string {
  const used = blocks ? new Set(blocks.map((b) => b.type)) : null;
  // классы блоков уникальны (sb-hero, sb-faq…), поэтому их стили не пересекаются с интерфейсом платформы
  const blockCss = BLOCKS.filter((d) => !used || used.has(d.type))
    .map((d) => d.css.trim())
    .join("\n");
  return `${themeCss(theme)}\n${BASE_CSS.trim()}\n${blockCss}\n`;
}

/** Стили всех блоков без переменных темы — подключаются в редакторе один раз для всех холстов и миниатюр. */
export function blocksCss(): string {
  return `${BASE_CSS.trim()}\n${BLOCKS.map((d) => d.css.trim()).join("\n")}\n`;
}

/** HTML одного блока; скрытые для устройства блоки получают служебный класс (FR5-2). */
export function renderBlock(block: Block, ctx: RenderContext): string {
  const def = getBlockDef(block.type);
  if (!def) return "";
  const html = def.render(resolveProps(block), { ...ctx, blockId: block.id });
  const hide = [block.hidden?.mobile ? "sb-hide-mobile" : "", block.hidden?.desktop ? "sb-hide-desktop" : ""]
    .filter(Boolean)
    .join(" ");
  return hide ? `<div class="${hide}">${html}</div>` : html;
}

export function renderBlocks(blocks: Block[], ctx: RenderContext): string {
  return blocks.map((b) => renderBlock(b, ctx)).join("\n");
}

export interface PageSeo {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface RenderPageOptions {
  siteName: string;
  siteId: string;
  pageTitle: string;
  seo?: PageSeo | null;
  blocks: Block[];
  /** Путь к файлу стилей относительно страницы, например "styles.css" или "../styles.css" */
  cssHref: string;
  formEndpoint: string;
  /** Канонический адрес страницы для meta og:url (необязательно) */
  canonicalUrl?: string;
}

/**
 * Небольшой скрипт отправки форм без перезагрузки страницы. Подключается только если на
 * странице есть форма; без JavaScript форма тоже работает (обычная отправка POST).
 */
export const FORM_SCRIPT = `document.querySelectorAll("form[data-sb-form]").forEach(function(f){f.addEventListener("submit",function(e){e.preventDefault();var b=f.querySelector("button[type=submit]"),m=f.querySelector(".sb-form-msg"),d={};new FormData(f).forEach(function(v,k){d[k]=v});b.disabled=true;fetch(f.action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||"Ошибка");m.textContent=f.dataset.success;m.hidden=false;f.reset()})}).catch(function(err){m.textContent=err.message||"Не удалось отправить заявку";m.hidden=false}).finally(function(){b.disabled=false})})});`;

/** Полный HTML-документ страницы для публикации и экспорта (FR6-2: валидный HTML5). */
export function renderPage(o: RenderPageOptions): string {
  const ctx: RenderContext = { mode: "publish", siteName: o.siteName, siteId: o.siteId, formEndpoint: o.formEndpoint };
  const title = o.seo?.title?.trim() || (o.pageTitle === o.siteName ? o.siteName : `${o.pageTitle} — ${o.siteName}`);
  const description = o.seo?.description?.trim();
  const hasForm = o.blocks.some((b) => b.type === "form");
  const meta = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${esc(title)}</title>`,
    description ? `<meta name="description" content="${esc(description)}">` : "",
    `<meta property="og:title" content="${esc(title)}">`,
    description ? `<meta property="og:description" content="${esc(description)}">` : "",
    o.seo?.ogImage && /^https?:\/\//.test(o.seo.ogImage) ? `<meta property="og:image" content="${esc(o.seo.ogImage)}">` : "",
    o.canonicalUrl ? `<link rel="canonical" href="${esc(o.canonicalUrl)}">` : "",
    `<meta name="generator" content="SiteBlocks">`,
    `<link rel="stylesheet" href="${esc(o.cssHref)}">`,
  ]
    .filter(Boolean)
    .join("\n    ");
  return `<!doctype html>
<html lang="ru">
  <head>
    ${meta}
  </head>
  <body class="sb-site" style="margin:0">
${renderBlocks(o.blocks, ctx)}
${hasForm ? `<script>${FORM_SCRIPT}</script>\n` : ""}  </body>
</html>
`;
}
