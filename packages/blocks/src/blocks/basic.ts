import { esc, list, safeUrl, str, text } from "../html.js";
import type { BlockDefinition, RenderContext } from "../types.js";

/** Нейтральная заглушка, пока пользователь не выбрал изображение (без внешних ресурсов). */
export const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">' +
      '<rect width="1200" height="675" fill="#dfe3ea"/>' +
      '<path d="M470 420l90-110 70 85 50-60 90 85z" fill="#b8bfcc"/><circle cx="700" cy="270" r="34" fill="#b8bfcc"/></svg>',
  );

export function image(value: unknown): string {
  const url = str({ v: value }, "v");
  return url ? safeUrl(url, PLACEHOLDER_IMAGE) : PLACEHOLDER_IMAGE;
}

export function button(ctx: RenderContext, field: string, label: string, url: string, variant = "primary"): string {
  if (!label) return "";
  return text(ctx, "a", field, label, `class="sb-btn sb-btn-${variant}" href="${safeUrl(url)}"`);
}

export const ALIGN = [
  { value: "left", label: "По левому краю" },
  { value: "center", label: "По центру" },
];

export const HEADER_CART_OPTIONS = [
  { value: "auto", label: "Авто (если на странице есть товары)" },
  { value: "always", label: "Показывать всегда" },
  { value: "never", label: "Скрыть" },
];

export function shouldShowHeaderCart(p: Record<string, unknown>, ctx: RenderContext): boolean {
  const mode = p["showCart"];
  if (mode === true || mode === "always") return true;
  if (mode === false || mode === "never") return false;
  return Boolean(ctx.hasCommerce);
}

export function headerCartButtonHtml(): string {
  return `<button type="button" class="sb-header-cart sb-cart-toggle" aria-label="Открыть корзину"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg><span class="sb-cart-badge sb-cart-count">0</span></button>`;
}

export const header: BlockDefinition = {
  type: "header",
  code: "ME101",
  title: "Шапка",
  category: "header",
  description: "Название сайта, меню, кнопка и корзина покупок",
  fields: [
    { key: "logo", label: "Название / логотип", kind: "text" },
    {
      key: "links",
      label: "Пункты меню",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "label", label: "Текст", kind: "text" },
        { key: "url", label: "Ссылка", kind: "url", placeholder: "#contacts" },
      ],
    },
    { key: "showCart", label: "Значок корзины в шапке", kind: "select", options: HEADER_CART_OPTIONS },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
  ],
  defaults: {
    logo: "Мой бизнес",
    links: [
      { label: "Услуги", url: "#services" },
      { label: "О нас", url: "#about" },
      { label: "Контакты", url: "#contacts" },
    ],
    showCart: "auto",
    buttonText: "Записаться",
    buttonUrl: "#contacts",
  },
  css: `
.sb-header{background:var(--sb-bg);border-bottom:1px solid rgba(0,0,0,.08);position:relative;z-index:30}
.sb-header .sb-wrap{display:flex;align-items:center;gap:20px;min-height:72px}
.sb-header-logo{font-weight:700;font-size:20px;margin-right:auto}
.sb-header-nav{display:flex;gap:24px}
.sb-header-nav a{color:inherit;text-decoration:none;opacity:.8;font-weight:500;transition:opacity .15s}
.sb-header-nav a:hover{opacity:1}
.sb-header-actions{display:flex;align-items:center;gap:14px}
.sb-header-cart{
  display:inline-flex;align-items:center;justify-content:center;position:relative;
  width:42px;height:42px;border-radius:50%;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.08);
  cursor:pointer;color:inherit;transition:all .18s ease;padding:0;
}
.sb-header-cart:hover{background:rgba(0,0,0,.08);transform:scale(1.05)}
.sb-cart-badge{
  position:absolute;top:-4px;right:-4px;background:var(--sb-primary);color:#fff;
  font-size:11px;font-weight:800;min-width:18px;height:18px;padding:0 4px;border-radius:999px;
  display:grid;place-items:center;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.2);
}
@container sbsite (max-width:767px){.sb-header-nav{display:none}.sb-header .sb-wrap{min-height:60px}}`,
  render(p, ctx) {
    const links = list(p, "links")
      .map((l, i) => text(ctx, "a", `links.${i}.label`, l.label, `href="${safeUrl(l.url)}"`))
      .join("");
    const cartBtn = shouldShowHeaderCart(p, ctx) ? headerCartButtonHtml() : "";
    const mainBtn = button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"));
    return `<header class="sb-header"><div class="sb-wrap">${text(ctx, "div", "logo", p.logo, 'class="sb-header-logo"')}<nav class="sb-header-nav">${links}</nav><div class="sb-header-actions">${mainBtn}${cartBtn}</div></div></header>`;
  },
};

export const hero: BlockDefinition = {
  type: "hero",
  code: "CR01",
  title: "Обложка",
  category: "cover",
  description: "Крупный заголовок, подзаголовок, кнопка и фоновое изображение",
  fields: [
    { key: "title", label: "Заголовок", kind: "textarea" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
    { key: "image", label: "Фоновое изображение (URL)", kind: "image" },
    { key: "textColor", label: "Цвет текста", kind: "color" },
    { key: "align", label: "Выравнивание", kind: "select", options: ALIGN },
    { key: "dark", label: "Затемнить фон", kind: "toggle" },
  ],
  defaults: {
    title: "Сайт для вашего бизнеса\nза один вечер",
    subtitle: "Расскажите о себе, покажите услуги и принимайте заявки от клиентов",
    buttonText: "Оставить заявку",
    buttonUrl: "#contacts",
    image: "",
    textColor: "",
    align: "center",
    dark: true,
  },
  css: `
.sb-hero{position:relative;padding:calc(var(--sb-section)*1.4) 0;background-size:cover;background-position:center;background-color:var(--sb-surface)}
.sb-hero.is-dark{color:#fff}
.sb-hero.has-custom-color, .sb-hero.has-custom-color h1, .sb-hero.has-custom-color p {color:inherit !important}
.sb-hero.is-dark::before{content:"";position:absolute;inset:0;background:rgba(10,14,22,.55)}
.sb-hero .sb-wrap{position:relative}
.sb-hero.is-center .sb-wrap{text-align:center}
.sb-hero h1{font-size:clamp(32px,5vw,56px);line-height:1.1;margin:0 0 20px;max-width:900px}
.sb-hero.is-center h1,.sb-hero.is-center p{margin-left:auto;margin-right:auto}
.sb-hero p{font-size:20px;opacity:.9;margin:0 0 32px;max-width:640px}
@container sbsite (max-width:767px){.sb-hero{padding:var(--sb-section) 0}.sb-hero h1{font-size:32px}.sb-hero p{font-size:17px}}`,
  render(p, ctx) {
    const img = str(p, "image");
    const customColor = str(p, "textColor");
    const cls = ["sb-hero", p.dark ? "is-dark" : "", customColor ? "has-custom-color" : "", p.align === "center" ? "is-center" : ""].filter(Boolean).join(" ");
    const styles: string[] = [];
    if (img) styles.push(`background-image:url('${image(img)}')`);
    if (customColor) styles.push(`color:${customColor} !important`);
    const bg = styles.length ? ` style="${styles.join(";")}"` : "";
    return `<section class="${cls}"${bg}><div class="sb-wrap">${text(ctx, "h1", "title", p.title, "", { multiline: true })}${text(ctx, "p", "subtitle", p.subtitle, "", { multiline: true })}${button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"))}</div></section>`;
  },
};

export const textBlock: BlockDefinition = {
  type: "text",
  code: "TX01",
  title: "Текст",
  category: "content",
  description: "Заголовок раздела и абзац текста",
  fields: [
    { key: "anchor", label: "Якорь раздела (для ссылок меню)", kind: "text", placeholder: "about" },
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Текст", kind: "textarea" },
    { key: "align", label: "Выравнивание", kind: "select", options: ALIGN },
  ],
  defaults: {
    anchor: "about",
    title: "О нас",
    text: "Мы работаем с 2015 года и помогли сотням клиентов. Расскажите здесь, чем вы отличаетесь от конкурентов и почему вам можно доверять.",
    align: "left",
  },
  css: `
.sb-text{padding:var(--sb-section) 0}
.sb-text .sb-wrap{max-width:820px}
.sb-text.is-center{text-align:center}
.sb-text p{font-size:18px;line-height:1.7;margin:0}`,
  render(p, ctx) {
    const id = str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
    const cls = p.align === "center" ? "sb-text is-center" : "sb-text";
    return `<section class="${cls}"${id}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${text(ctx, "p", "text", p.text, "", { multiline: true })}</div></section>`;
  },
};

export const features: BlockDefinition = {
  type: "features",
  code: "FE01",
  title: "Преимущества",
  category: "content",
  description: "Карточки с преимуществами или услугами в несколько колонок",
  fields: [
    { key: "anchor", label: "Якорь раздела", kind: "text", placeholder: "services" },
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "columns",
      label: "Колонок",
      kind: "select",
      options: [
        { value: "2", label: "2" },
        { value: "3", label: "3" },
        { value: "4", label: "4" },
      ],
    },
    {
      key: "items",
      label: "Карточки",
      kind: "list",
      maxItems: 8,
      itemFields: [
        { key: "icon", label: "Значок (эмодзи)", kind: "text" },
        { key: "title", label: "Заголовок", kind: "text" },
        { key: "text", label: "Описание", kind: "textarea" },
      ],
    },
  ],
  defaults: {
    anchor: "services",
    title: "Почему выбирают нас",
    columns: "3",
    items: [
      { icon: "⚡", title: "Быстро", text: "Выполняем заказы в день обращения" },
      { icon: "🛡", title: "Надежно", text: "Гарантия на все работы 12 месяцев" },
      { icon: "💬", title: "На связи", text: "Отвечаем в мессенджерах без выходных" },
    ],
  },
  css: `
.sb-features{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-features-grid{display:grid;gap:24px;grid-template-columns:repeat(var(--cols),1fr)}
.sb-card{background:var(--sb-bg);border-radius:var(--sb-radius);padding:28px}
.sb-card-icon{font-size:32px;line-height:1;margin-bottom:16px}
.sb-card h3{margin:0 0 8px;font-size:20px}
.sb-card p{margin:0;opacity:.8}
@container sbsite (max-width:767px){.sb-features-grid{grid-template-columns:1fr}}`,
  render(p, ctx) {
    const cols = ["2", "3", "4"].includes(str(p, "columns")) ? str(p, "columns") : "3";
    const id = str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
    const cards = list(p, "items")
      .map(
        (it, i) =>
          `<div class="sb-card">${text(ctx, "div", `items.${i}.icon`, it.icon, 'class="sb-card-icon" aria-hidden="true"')}${text(ctx, "h3", `items.${i}.title`, it.title)}${text(ctx, "p", `items.${i}.text`, it.text, "", { multiline: true })}</div>`,
      )
      .join("");
    return `<section class="sb-features"${id}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-features-grid" style="--cols:${cols}">${cards}</div></div></section>`;
  },
};

export const imageBlock: BlockDefinition = {
  type: "image",
  code: "IM01",
  title: "Изображение",
  category: "media",
  description: "Изображение с подписью",
  fields: [
    { key: "image", label: "Изображение (URL)", kind: "image" },
    { key: "alt", label: "Описание для незрячих (alt)", kind: "text" },
    { key: "caption", label: "Подпись", kind: "text" },
    {
      key: "width",
      label: "Ширина",
      kind: "select",
      options: [
        { value: "content", label: "По ширине текста" },
        { value: "full", label: "На всю ширину" },
      ],
    },
  ],
  defaults: { image: "", alt: "", caption: "Подпись к изображению", width: "content" },
  css: `
.sb-image{padding:calc(var(--sb-section)/2) 0}
.sb-image figure{margin:0}
.sb-image img{display:block;width:100%;height:auto;border-radius:var(--sb-radius)}
.sb-image.is-full .sb-wrap{max-width:none;padding:0}
.sb-image.is-full img{border-radius:0}
.sb-image figcaption{text-align:center;opacity:.7;margin-top:12px;font-size:15px}`,
  render(p, ctx) {
    const full = p.width === "full";
    const caption = str(p, "caption") || ctx.mode === "editor" ? text(ctx, "figcaption", "caption", p.caption) : "";
    return `<section class="sb-image${full ? " is-full" : ""}"><div class="sb-wrap"><figure><img src="${image(p.image)}" alt="${esc(p.alt)}" loading="lazy">${caption}</figure></div></section>`;
  },
};

export const contacts: BlockDefinition = {
  type: "contacts",
  code: "CN01",
  title: "Контакты",
  category: "contacts",
  description: "Телефон, e-mail, адрес и часы работы",
  fields: [
    { key: "anchor", label: "Якорь раздела", kind: "text", placeholder: "contacts" },
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "phone", label: "Телефон", kind: "text" },
    { key: "email", label: "E-mail", kind: "text" },
    { key: "address", label: "Адрес", kind: "textarea" },
    { key: "hours", label: "Часы работы", kind: "text" },
  ],
  defaults: {
    anchor: "contacts",
    title: "Контакты",
    phone: "+7 (900) 000-00-00",
    email: "hello@example.ru",
    address: "г. Нальчик, ул. Ленина, 1",
    hours: "Пн–Пт 9:00–19:00",
  },
  css: `
.sb-contacts{padding:var(--sb-section) 0}
.sb-contacts-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:24px}
.sb-contact{background:var(--sb-surface);border-radius:var(--sb-radius);padding:24px}
.sb-contact span{display:block;font-size:14px;opacity:.65;margin-bottom:4px}
.sb-contact a,.sb-contact div{font-size:18px;color:inherit;text-decoration:none}
@container sbsite (max-width:767px){.sb-contacts-grid{grid-template-columns:1fr}}`,
  render(p, ctx) {
    const phone = str(p, "phone");
    const email = str(p, "email");
    const item = (label: string, html: string) => (html ? `<div class="sb-contact"><span>${label}</span>${html}</div>` : "");
    const id = str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
    return `<section class="sb-contacts"${id}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-contacts-grid">${item("Телефон", phone ? text(ctx, "a", "phone", phone, `href="tel:${esc(phone.replace(/[^\d+]/g, ""))}"`) : "")}${item("E-mail", email ? text(ctx, "a", "email", email, `href="mailto:${esc(email)}"`) : "")}${item("Адрес", text(ctx, "div", "address", p.address, "", { multiline: true }))}${item("Часы работы", text(ctx, "div", "hours", p.hours))}</div></div></section>`;
  },
};

export const footer: BlockDefinition = {
  type: "footer",
  code: "FT101",
  title: "Подвал",
  category: "footer",
  description: "Копирайт и дополнительные ссылки",
  fields: [
    { key: "text", label: "Текст", kind: "text" },
    {
      key: "links",
      label: "Ссылки",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "label", label: "Текст", kind: "text" },
        { key: "url", label: "Ссылка", kind: "url" },
      ],
    },
  ],
  defaults: {
    text: "© 2026 Мой бизнес. Все права защищены.",
    links: [{ label: "Политика конфиденциальности", url: "#" }],
  },
  css: `
.sb-footer{padding:32px 0;background:var(--sb-text);color:var(--sb-bg);font-size:14px}
.sb-footer .sb-wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
.sb-footer nav{display:flex;gap:20px}
.sb-footer a{color:inherit;opacity:.75}`,
  render(p, ctx) {
    const links = list(p, "links")
      .map((l, i) => text(ctx, "a", `links.${i}.label`, l.label, `href="${safeUrl(l.url)}"`))
      .join("");
    return `<footer class="sb-footer"><div class="sb-wrap">${text(ctx, "div", "text", p.text)}<nav>${links}</nav></div></footer>`;
  },
};
