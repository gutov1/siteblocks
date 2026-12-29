import { esc, list, safeUrl, str, text } from "../html.js";
import type { BlockDefinition } from "../types.js";
import { button, headerCartButtonHtml, HEADER_CART_OPTIONS, image, shouldShowHeaderCart } from "./basic.js";

function anchorAttr(p: Record<string, unknown>): string {
  return str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
}

const ANCHOR = (placeholder: string) =>
  ({ key: "anchor", label: "Якорь раздела (для ссылок меню)", kind: "text", placeholder }) as const;

// ------------------------------------------------------------------ ШАПКА (Header)

export const headerCentered: BlockDefinition = {
  type: "header_centered",
  code: "ME201",
  title: "Шапка с лого по центру",
  category: "header",
  description: "Меню слева, название бренда по центру, телефон, кнопка и корзина справа",
  fields: [
    { key: "logo", label: "Название / бренд", kind: "text" },
    {
      key: "links",
      label: "Пункты меню",
      kind: "list",
      maxItems: 5,
      itemFields: [
        { key: "label", label: "Текст", kind: "text" },
        { key: "url", label: "Ссылка", kind: "url", placeholder: "#about" },
      ],
    },
    { key: "phone", label: "Телефон", kind: "text" },
    { key: "showCart", label: "Значок корзины в шапке", kind: "select", options: HEADER_CART_OPTIONS },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
  ],
  defaults: {
    logo: "STUDIO NORD",
    links: [
      { label: "Каталог", url: "#catalog" },
      { label: "О бренде", url: "#about" },
      { label: "Контакты", url: "#contacts" },
    ],
    phone: "+7 (900) 000-00-00",
    showCart: "auto",
    buttonText: "Связаться",
    buttonUrl: "#contacts",
  },
  css: `
.sb-hdr2{background:var(--sb-bg);border-bottom:1px solid rgba(0,0,0,.08);position:relative;z-index:30}
.sb-hdr2 .sb-wrap{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px;min-height:76px}
.sb-hdr2-nav{display:flex;gap:20px;flex-wrap:wrap}
.sb-hdr2-nav a{color:inherit;text-decoration:none;opacity:.8;font-size:15px;font-weight:500}
.sb-hdr2-nav a:hover{opacity:1}
.sb-hdr2-logo{font-weight:800;font-size:21px;letter-spacing:.04em;text-align:center}
.sb-hdr2-right{display:flex;align-items:center;justify-content:flex-end;gap:14px}
.sb-hdr2-phone{color:inherit;text-decoration:none;font-weight:600;font-size:14.5px;white-space:nowrap}
@container sbsite (max-width:767px){.sb-hdr2 .sb-wrap{grid-template-columns:1fr auto}.sb-hdr2-nav,.sb-hdr2-phone{display:none}.sb-hdr2-logo{text-align:left}}`,
  render(p, ctx) {
    const links = list(p, "links")
      .map((l, i) => text(ctx, "a", `links.${i}.label`, l.label, `href="${safeUrl(l.url)}"`))
      .join("");
    const phone = str(p, "phone");
    const phoneHtml = phone ? text(ctx, "a", "phone", phone, `class="sb-hdr2-phone" href="tel:${esc(phone.replace(/[^\d+]/g, ""))}"`) : "";
    const cartBtn = shouldShowHeaderCart(p, ctx) ? headerCartButtonHtml() : "";
    const mainBtn = button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"));
    return `<header class="sb-hdr2"><div class="sb-wrap"><nav class="sb-hdr2-nav">${links}</nav>${text(ctx, "div", "logo", p.logo, 'class="sb-hdr2-logo"')}<div class="sb-hdr2-right">${phoneHtml}${mainBtn}${cartBtn}</div></div></header>`;
  },
};

// ------------------------------------------------------------------ ОБЛОЖКИ (Cover)

export const heroSplit: BlockDefinition = {
  type: "hero_split",
  code: "CR202",
  title: "Обложка с фото сбоку",
  category: "cover",
  description: "Двухколоночная обложка: заголовок и кнопки с одной стороны, крупное фото с другой",
  fields: [
    ANCHOR("top"),
    { key: "badge", label: "Надзаголовок / бейдж", kind: "text" },
    { key: "title", label: "Заголовок", kind: "textarea" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    { key: "buttonText", label: "Основная кнопка", kind: "text" },
    { key: "buttonUrl", label: "Ссылка основной кнопки", kind: "url" },
    { key: "secondaryText", label: "Вторая кнопка (необязательно)", kind: "text" },
    { key: "secondaryUrl", label: "Ссылка второй кнопки", kind: "url" },
    { key: "image", label: "Изображение (URL)", kind: "image" },
    {
      key: "imagePosition",
      label: "Расположение фото",
      kind: "select",
      options: [
        { value: "right", label: "Фото справа" },
        { value: "left", label: "Фото слева" },
      ],
    },
  ],
  defaults: {
    anchor: "top",
    badge: "Новое решение 2026",
    title: "Создавайте яркие проекты без лишних затрат",
    subtitle: "Продуманный дизайн, быстрый запуск за один вечер и встроенный прием онлайн-платежей от ваших клиентов.",
    buttonText: "Выбрать тариф",
    buttonUrl: "#contacts",
    secondaryText: "Подробнее",
    secondaryUrl: "#about",
    image: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80",
    imagePosition: "right",
  },
  css: `
.sb-hsplit{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-hsplit-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center}
.sb-hsplit.is-left .sb-hsplit-media{order:-1}
.sb-hsplit-badge{
  display:inline-block;font-size:12.5px;font-weight:700;letter-spacing:.03em;
  background:rgba(7,115,242,.1);color:var(--sb-primary);padding:5px 12px;border-radius:999px;margin-bottom:16px;
}
.sb-hsplit h1{font-size:clamp(30px,4.2vw,50px);line-height:1.12;margin:0 0 18px}
.sb-hsplit p{font-size:18px;line-height:1.6;opacity:.8;margin:0 0 28px}
.sb-hsplit-btns{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.sb-btn-ghost{background:transparent;color:inherit;border:1px solid rgba(0,0,0,.18)}
.sb-hsplit-media img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--sb-radius);display:block;box-shadow:0 16px 36px rgba(0,0,0,.08)}
@container sbsite (max-width:767px){.sb-hsplit-grid{grid-template-columns:1fr;gap:28px}.sb-hsplit.is-left .sb-hsplit-media{order:0}}`,
  render(p, ctx) {
    const left = str(p, "imagePosition") === "left";
    const badge = str(p, "badge") ? `<div class="sb-hsplit-badge">${text(ctx, "span", "badge", p.badge)}</div>` : "";
    const sec = str(p, "secondaryText") ? button(ctx, "secondaryText", str(p, "secondaryText"), str(p, "secondaryUrl"), "ghost") : "";
    return `<section class="sb-hsplit${left ? " is-left" : ""}"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-hsplit-grid">
      <div>
        ${badge}
        ${text(ctx, "h1", "title", p.title, "", { multiline: true })}
        ${text(ctx, "p", "subtitle", p.subtitle, "", { multiline: true })}
        <div class="sb-hsplit-btns">${button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"))}${sec}</div>
      </div>
      <div class="sb-hsplit-media"><img src="${image(p.image)}" alt="${esc(str(p, "title"))}" loading="lazy"></div>
    </div>
  </div>
</section>`;
  },
};

export const bannerPromo: BlockDefinition = {
  type: "banner_promo",
  code: "CT201",
  title: "Промо-баннер со скидкой",
  category: "cover",
  description: "Контрастный акционный блок с бейджем скидки, текстом и целевой кнопкой",
  fields: [
    ANCHOR("promo"),
    { key: "badge", label: "Бейдж акции (напр. «−20% до конца недели»)", kind: "text" },
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Условия акции", kind: "textarea" },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
  ],
  defaults: {
    anchor: "promo",
    badge: "Скидка 15% на первый заказ",
    title: "Закажите сегодня и получите подарок",
    text: "Используйте промокод START10 при оформлении заказа в корзине или оставьте заявку по кнопке справа.",
    buttonText: "Воспользоваться",
    buttonUrl: "#contacts",
  },
  css: `
.sb-promo{padding:calc(var(--sb-section)*.6) 0;background:var(--sb-bg)}
.sb-promo-box{
  background:var(--sb-text);color:var(--sb-bg);border-radius:var(--sb-radius);padding:40px 44px;
  display:flex;align-items:center;justify-content:space-between;gap:28px;flex-wrap:wrap;
}
.sb-promo-left{flex:1;min-width:260px}
.sb-promo-badge{
  display:inline-block;background:var(--sb-primary);color:#fff;font-size:12px;font-weight:700;
  padding:4px 12px;border-radius:999px;margin-bottom:12px;
}
.sb-promo-left h2{font-size:clamp(24px,3vw,32px);margin:0 0 10px}
.sb-promo-left p{opacity:.8;font-size:16px;margin:0;max-width:620px}
@container sbsite (max-width:767px){.sb-promo-box{padding:28px 22px}}`,
  render(p, ctx) {
    const badge = str(p, "badge") ? `<div class="sb-promo-badge">${text(ctx, "span", "badge", p.badge)}</div>` : "";
    return `<section class="sb-promo"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-promo-box">
      <div class="sb-promo-left">${badge}${text(ctx, "h2", "title", p.title)}${text(ctx, "p", "text", p.text, "", { multiline: true })}</div>
      <div>${button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"))}</div>
    </div>
  </div>
</section>`;
  },
};

// ------------------------------------------------------------------ КОНТЕНТ (Content)

export const aboutSplit: BlockDefinition = {
  type: "about_split",
  code: "AB201",
  title: "О проекте с фото",
  category: "content",
  description: "Двухколоночный раздел: изображение, подробный рассказ и кнопка",
  fields: [
    ANCHOR("about-project"),
    { key: "eyebrow", label: "Подпись над заголовком", kind: "text" },
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Основной текст", kind: "textarea" },
    { key: "image", label: "Изображение (URL)", kind: "image" },
    {
      key: "imageSide",
      label: "Положение изображения",
      kind: "select",
      options: [
        { value: "left", label: "Слева" },
        { value: "right", label: "Справа" },
      ],
    },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
  ],
  defaults: {
    anchor: "about-project",
    eyebrow: "Наша история",
    title: "Подход, в котором важна каждая деталь",
    text: "Мы объединяем экспертизу команды, проверенные материалы и прозрачные сроки. Каждый проект проходит внутренний контроль качества перед запуском.",
    image: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=900&q=80",
    imageSide: "left",
    buttonText: "Связаться с нами",
    buttonUrl: "#contacts",
  },
  css: `
.sb-about{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-about-grid{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center}
.sb-about.is-right .sb-about-media{order:2}
.sb-about-media img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--sb-radius);display:block}
.sb-about-eyebrow{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--sb-primary);margin-bottom:10px}
.sb-about-body h2{font-size:clamp(26px,3.2vw,36px);line-height:1.2;margin:0 0 16px}
.sb-about-body p{font-size:17px;line-height:1.7;opacity:.85;margin:0 0 24px}
@container sbsite (max-width:767px){.sb-about-grid{grid-template-columns:1fr;gap:28px}.sb-about.is-right .sb-about-media{order:0}}`,
  render(p, ctx) {
    const right = str(p, "imageSide") === "right";
    const eyebrow = str(p, "eyebrow") ? `<div class="sb-about-eyebrow">${text(ctx, "span", "eyebrow", p.eyebrow)}</div>` : "";
    return `<section class="sb-about${right ? " is-right" : ""}"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-about-grid">
      <div class="sb-about-media"><img src="${image(p.image)}" alt="${esc(str(p, "title"))}" loading="lazy"></div>
      <div class="sb-about-body">${eyebrow}${text(ctx, "h2", "title", p.title)}${text(ctx, "p", "text", p.text, "", { multiline: true })}${button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"))}</div>
    </div>
  </div>
</section>`;
  },
};

export const stats: BlockDefinition = {
  type: "stats",
  code: "NM101",
  title: "Цифры и факты",
  category: "content",
  description: "Ключевые показатели бизнеса крупным шрифтом в 3 или 4 колонки",
  fields: [
    ANCHOR("stats"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Показатели",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "value", label: "Цифра (напр. «10+»)", kind: "text" },
        { key: "label", label: "Подпись", kind: "text" },
        { key: "note", label: "Пояснение", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "stats",
    title: "Наши результаты в цифрах",
    items: [
      { value: "8 лет", label: "Опыт на рынке", note: "работаем с 2018 года" },
      { value: "4 200+", label: "Выполненных заказов", note: "частные и корпоративные клиенты" },
      { value: "99%", label: "Сдано в срок", note: "соблюдаем договор и дедлайны" },
      { value: "24/7", label: "Поддержка клиентов", note: "отвечаем без выходных" },
    ],
  },
  css: `
.sb-stats{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px}
.sb-stat{background:var(--sb-bg);border-radius:var(--sb-radius);padding:28px 24px;border:1px solid rgba(0,0,0,.06)}
.sb-stat-val{font-size:clamp(30px,3.8vw,44px);font-weight:800;color:var(--sb-primary);line-height:1.1;margin-bottom:8px}
.sb-stat-lbl{font-size:17px;font-weight:700;margin-bottom:4px}
.sb-stat-note{font-size:14px;opacity:.68}`,
  render(p, ctx) {
    const cards = list(p, "items")
      .map(
        (it, i) =>
          `<div class="sb-stat">${text(ctx, "div", `items.${i}.value`, it.value, 'class="sb-stat-val"')}${text(ctx, "div", `items.${i}.label`, it.label, 'class="sb-stat-lbl"')}${text(ctx, "div", `items.${i}.note`, it.note, 'class="sb-stat-note"')}</div>`,
      )
      .join("");
    const title = str(p, "title") ? text(ctx, "h2", "title", p.title, 'class="sb-h2"') : "";
    return `<section class="sb-stats"${anchorAttr(p)}><div class="sb-wrap">${title}<div class="sb-stats-grid">${cards}</div></div></section>`;
  },
};

export const partners: BlockDefinition = {
  type: "partners",
  code: "PL101",
  title: "Партнеры и бренды",
  category: "content",
  description: "Сетка логотипов или названий компаний-партнеров",
  fields: [
    ANCHOR("partners"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Бренды",
      kind: "list",
      maxItems: 12,
      itemFields: [
        { key: "name", label: "Название бренда", kind: "text" },
        { key: "role", label: "Категория / город", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "partners",
    title: "Нам доверяют",
    items: [
      { name: "АЛЬФА-СТРОЙ", role: "девелопер" },
      { name: "МЕДИКА ПЛЮС", role: "сеть клиник" },
      { name: "ГРИНМАРКЕТ", role: "эко-ритейл" },
      { name: "ТЕХНОЛАЙН", role: "IT-сервис" },
      { name: "НОРД КОФЕ", role: "обжарщики" },
    ],
  },
  css: `
.sb-partners{padding:calc(var(--sb-section)*.8) 0;background:var(--sb-bg)}
.sb-partners-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px}
.sb-partner-box{
  background:var(--sb-surface);border:1px solid rgba(0,0,0,.07);border-radius:var(--sb-radius);
  padding:22px 18px;text-align:center;
}
.sb-partner-name{font-weight:800;font-size:16px;letter-spacing:.04em}
.sb-partner-role{font-size:12.5px;opacity:.6;margin-top:4px}`,
  render(p, ctx) {
    const items = list(p, "items")
      .map(
        (it, i) =>
          `<div class="sb-partner-box">${text(ctx, "div", `items.${i}.name`, it.name, 'class="sb-partner-name"')}${str(it, "role") || ctx.mode === "editor" ? text(ctx, "div", `items.${i}.role`, it.role, 'class="sb-partner-role"') : ""}</div>`,
      )
      .join("");
    return `<section class="sb-partners"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-partners-grid">${items}</div></div></section>`;
  },
};

// ------------------------------------------------------------------ МЕДИА (Media)

export const portfolioCards: BlockDefinition = {
  type: "portfolio_cards",
  code: "GL202",
  title: "Кейсы и проекты",
  category: "media",
  description: "Карточки работ с фотографиями, категориями, описанием результата и ссылкой",
  fields: [
    ANCHOR("cases"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    {
      key: "items",
      label: "Проекты",
      kind: "list",
      maxItems: 9,
      itemFields: [
        { key: "image", label: "Фото (URL)", kind: "image" },
        { key: "tag", label: "Тег / сфера", kind: "text" },
        { key: "title", label: "Название проекта", kind: "text" },
        { key: "text", label: "Результат / описание", kind: "textarea" },
        { key: "url", label: "Ссылка (необязательно)", kind: "url" },
      ],
    },
  ],
  defaults: {
    anchor: "cases",
    title: "Реализованные проекты",
    subtitle: "Подборка последних кейсов с фотографиями и ключевыми результатами",
    items: [
      {
        image: "https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=700&q=80",
        tag: "Интерьер",
        title: "Офис для IT-команды 320 м²",
        text: "Полный цикл проектирования и комплектации за 6 недель с экономией бюджета 12%.",
        url: "",
      },
      {
        image: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=700&q=80",
        tag: "Брендинг",
        title: "Запуск онлайн-витрины сети кофеен",
        text: "Разработали каталог меню и подключили онлайн-оплату: +38% повторных заказов.",
        url: "",
      },
      {
        image: "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=700&q=80",
        tag: "Маркетинг",
        title: "Продвижение сервиса доставки",
        text: "Снизили стоимость привлечения заявки в 2 раза и автоматизировали прием оплат.",
        url: "",
      },
    ],
  },
  css: `
.sb-cases{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-cases-sub{opacity:.75;font-size:17px;margin:-18px 0 32px;max-width:680px}
.sb-cases-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px}
.sb-case-card{background:var(--sb-bg);border-radius:var(--sb-radius);overflow:hidden;border:1px solid rgba(0,0,0,.07);display:flex;flex-direction:column}
.sb-case-card img{width:100%;aspect-ratio:16/10;object-fit:cover;display:block}
.sb-case-body{padding:22px;display:flex;flex-direction:column;flex:1}
.sb-case-tag{font-size:12px;font-weight:700;color:var(--sb-primary);text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px}
.sb-case-body h3{font-size:19px;margin:0 0 8px}
.sb-case-body p{font-size:14.5px;opacity:.78;line-height:1.55;margin:0 0 14px;flex:1}
.sb-case-link{font-size:14px;font-weight:600;text-decoration:none}`,
  render(p, ctx) {
    const cards = list(p, "items")
      .map((it, i) => {
        const tag = str(it, "tag") ? text(ctx, "div", `items.${i}.tag`, it.tag, 'class="sb-case-tag"') : "";
        const link = str(it, "url") ? `<a class="sb-case-link" href="${safeUrl(it.url)}">Смотреть подробнее →</a>` : "";
        return `<article class="sb-case-card"><img src="${image(it.image)}" alt="${esc(str(it, "title"))}" loading="lazy"><div class="sb-case-body">${tag}${text(ctx, "h3", `items.${i}.title`, it.title)}${text(ctx, "p", `items.${i}.text`, it.text, "", { multiline: true })}${link}</div></article>`;
      })
      .join("");
    const sub = str(p, "subtitle") ? text(ctx, "p", "subtitle", p.subtitle, 'class="sb-cases-sub"', { multiline: true }) : "";
    return `<section class="sb-cases"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${sub}<div class="sb-cases-grid">${cards}</div></div></section>`;
  },
};

function embedVideoUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.hostname.includes("youtube.com") || u.hostname.includes("youtube-nocookie.com")) {
      const v = u.searchParams.get("v");
      if (v && /^[\w-]{6,20}$/.test(v)) return `https://www.youtube-nocookie.com/embed/${v}`;
      if (u.pathname.startsWith("/embed/")) return `https://www.youtube-nocookie.com${u.pathname}`;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
    if (u.hostname.includes("rutube.ru")) {
      const m = /\/video\/([0-9a-fA-F]+)/.exec(u.pathname);
      if (m) return `https://rutube.ru/play/embed/${m[1]}`;
    }
    return null;
  } catch {
    return null;
  }
}

export const videoEmbed: BlockDefinition = {
  type: "video_embed",
  code: "VD01",
  title: "Видео-обзор",
  category: "media",
  description: "Видеопрезентация (YouTube, Rutube, Vimeo) или обложка видео с кнопкой воспроизведения",
  fields: [
    ANCHOR("video"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "subtitle", label: "Описание", kind: "textarea" },
    { key: "videoUrl", label: "Ссылка на видео (YouTube / Rutube / Vimeo)", kind: "url", placeholder: "https://youtube.com/watch?v=..." },
    { key: "poster", label: "Обложка видео (URL, если не указано видео)", kind: "image" },
    { key: "caption", label: "Подпись под видео", kind: "text" },
  ],
  defaults: {
    anchor: "video",
    title: "Посмотрите видео о нашем продукте",
    subtitle: "За 2 минуты покажем ключевые возможности и процесс работы",
    videoUrl: "",
    poster: "https://images.unsplash.com/photo-1536240478700-b869070f9279?auto=format&fit=crop&w=1100&q=80",
    caption: "Короткий видео-тур по производству и сервису",
  },
  css: `
.sb-video{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-video .sb-wrap{max-width:920px}
.sb-video-sub{opacity:.75;margin:-18px 0 28px;font-size:17px}
.sb-video-frame{position:relative;aspect-ratio:16/9;border-radius:var(--sb-radius);overflow:hidden;background:#0f172a;box-shadow:0 16px 40px rgba(0,0,0,.12)}
.sb-video-frame iframe,.sb-video-frame img{width:100%;height:100%;border:0;object-fit:cover;display:block}
.sb-video-play{
  position:absolute;inset:0;display:grid;place-items:center;background:rgba(15,23,42,.35);
  color:#fff;text-decoration:none;transition:background .2s ease;
}
.sb-video-play:hover{background:rgba(15,23,42,.5)}
.sb-video-circle{
  width:76px;height:76px;border-radius:50%;background:var(--sb-primary);color:#fff;
  display:grid;place-items:center;font-size:28px;box-shadow:0 10px 28px rgba(0,0,0,.3);padding-left:4px;
}
.sb-video-cap{text-align:center;opacity:.68;font-size:14.5px;margin-top:12px}`,
  render(p, ctx) {
    const rawVideo = str(p, "videoUrl");
    const embed = rawVideo && ctx.mode === "publish" ? embedVideoUrl(rawVideo) : null;
    const body = embed
      ? `<iframe src="${esc(embed)}" title="${esc(str(p, "title") || "Видео")}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`
      : `<img src="${image(p.poster)}" alt="${esc(str(p, "title"))}" loading="lazy">${
          rawVideo && ctx.mode === "publish"
            ? `<a class="sb-video-play" href="${safeUrl(rawVideo)}" target="_blank" rel="noopener" aria-label="Смотреть видео"><span class="sb-video-circle">▶</span></a>`
            : `<div class="sb-video-play"><span class="sb-video-circle" aria-hidden="true">▶</span></div>`
        }`;
    const sub = str(p, "subtitle") ? text(ctx, "p", "subtitle", p.subtitle, 'class="sb-video-sub"', { multiline: true }) : "";
    const cap = str(p, "caption") ? text(ctx, "div", "caption", p.caption, 'class="sb-video-cap"') : "";
    return `<section class="sb-video"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${sub}<div class="sb-video-frame">${body}</div>${cap}</div></section>`;
  },
};

// ------------------------------------------------------------------ ФОРМЫ (Forms)

const INLINE_TYPES = [
  { value: "text", label: "Строка" },
  { value: "tel", label: "Телефон" },
  { value: "email", label: "E-mail" },
];

export const formInline: BlockDefinition = {
  type: "form_inline",
  code: "BF204",
  title: "Быстрая форма в одну строку",
  category: "forms",
  description: "Компактная форма для быстрого заказа звонка или подписки в линию",
  fields: [
    ANCHOR("subscribe"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Подзаголовок", kind: "textarea" },
    {
      key: "fields",
      label: "Поля формы",
      kind: "list",
      maxItems: 3,
      itemFields: [
        { key: "label", label: "Подпись / подсказка", kind: "text" },
        { key: "type", label: "Тип", kind: "select", options: INLINE_TYPES },
        { key: "required", label: "Обязательное", kind: "toggle" },
      ],
    },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "successText", label: "Сообщение после отправки", kind: "text" },
  ],
  defaults: {
    anchor: "subscribe",
    title: "Перезвоним за 10 минут",
    text: "Оставьте контакты — поможем с выбором и рассчитаем точную стоимость",
    fields: [
      { label: "Ваше имя", type: "text", required: true },
      { label: "Телефон или E-mail", type: "tel", required: true },
    ],
    buttonText: "Жду звонка",
    successText: "Спасибо! Мы уже получили вашу заявку и скоро свяжемся.",
  },
  css: `
.sb-fline{padding:calc(var(--sb-section)*.85) 0;background:var(--sb-text);color:var(--sb-bg)}
.sb-fline-head{text-align:center;max-width:640px;margin:0 auto 28px}
.sb-fline-head h2{margin:0 0 10px;font-size:clamp(24px,3.2vw,34px)}
.sb-fline-head p{margin:0;opacity:.8;font-size:16.5px}
.sb-fline form{max-width:860px;margin:0 auto}
.sb-fline-row{display:flex;gap:12px;flex-wrap:wrap;align-items:stretch}
.sb-fline-inp{
  flex:1;min-width:200px;padding:14px 16px;border:0;border-radius:var(--sb-radius);
  font:inherit;font-size:15px;background:#fff;color:#0f172a;
}
.sb-fline-consent{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:14px;font-size:13px;opacity:.8}
.sb-fline-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.sb-fline .sb-form-msg{margin-top:14px;text-align:center;font-weight:600;color:#fff}
.sb-fline .sb-form-msg[hidden]{display:none}`,
  render(p, ctx) {
    const inputs = list(p, "fields")
      .map((f, i) => {
        const type = INLINE_TYPES.some((t) => t.value === f.type) ? String(f.type) : "text";
        const req = f.required ? " required" : "";
        return `<input class="sb-fline-inp" type="${type}" name="f${i}" placeholder="${esc(f.label)}" aria-label="${esc(f.label)}"${req}>`;
      })
      .join("");
    const action = ctx.formEndpoint && ctx.siteId ? `${ctx.formEndpoint}/${esc(ctx.siteId)}` : "#";
    return `<section class="sb-fline"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-fline-head">${text(ctx, "h2", "title", p.title)}${text(ctx, "p", "text", p.text, "", { multiline: true })}</div>
    <form method="post" action="${action}" data-sb-form data-success="${esc(p.successText)}">
      <input type="hidden" name="_block" value="${esc(ctx.blockId ?? "")}">
      <div class="sb-fline-hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></div>
      <div class="sb-fline-row">${inputs}${text(ctx, "button", "buttonText", p.buttonText, 'class="sb-btn sb-btn-primary" type="submit"')}</div>
      <label class="sb-fline-consent"><input type="checkbox" name="_consent" required><span>Я согласен на обработку персональных данных</span></label>
      <div class="sb-form-msg" role="status" hidden></div>
    </form>
  </div>
</section>`;
  },
};

// ------------------------------------------------------------------ КОНТАКТЫ (Contacts)

export const contactsMap: BlockDefinition = {
  type: "contacts_map",
  code: "CN202",
  title: "Контакты с точкой на карте",
  category: "contacts",
  description: "Контакты и мессенджеры слева, карточка адреса и построения маршрута справа",
  fields: [
    ANCHOR("location"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "phone", label: "Телефон", kind: "text" },
    { key: "email", label: "E-mail", kind: "text" },
    { key: "address", label: "Адрес", kind: "textarea" },
    { key: "hours", label: "Режим работы", kind: "text" },
    { key: "telegram", label: "Ссылка на Telegram", kind: "url" },
    { key: "whatsapp", label: "Ссылка на WhatsApp", kind: "url" },
    { key: "mapUrl", label: "Ссылка на карту", kind: "url" },
  ],
  defaults: {
    anchor: "location",
    title: "Как нас найти",
    phone: "+7 (900) 000-00-00",
    email: "hello@example.ru",
    address: "г. Москва, ул. Тверская, д. 12, офис 204",
    hours: "Ежедневно с 10:00 до 21:00",
    telegram: "https://t.me/",
    whatsapp: "https://wa.me/",
    mapUrl: "https://yandex.ru/maps/",
  },
  css: `
.sb-cmap{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-cmap-grid{display:grid;grid-template-columns:1fr 1.1fr;gap:32px;align-items:stretch}
.sb-cmap-info{background:var(--sb-surface);border-radius:var(--sb-radius);padding:32px;display:grid;gap:18px;align-content:start}
.sb-cmap-item span{display:block;font-size:13px;opacity:.6;margin-bottom:3px}
.sb-cmap-item a,.sb-cmap-item div{font-size:18px;font-weight:600;color:inherit;text-decoration:none}
.sb-cmap-soc{display:flex;gap:10px;flex-wrap:wrap;padding-top:6px}
.sb-cmap-pill{
  padding:8px 16px;border-radius:999px;background:var(--sb-bg);border:1px solid rgba(0,0,0,.12);
  font-size:13.5px;font-weight:600;color:inherit;text-decoration:none;
}
.sb-cmap-pill:hover{border-color:var(--sb-primary);color:var(--sb-primary)}
.sb-cmap-card{
  border-radius:var(--sb-radius);padding:32px;display:flex;flex-direction:column;justify-content:space-between;
  background:linear-gradient(135deg,#e2e8f0 0%,#f1f5f9 100%);border:1px solid rgba(0,0,0,.08);min-height:280px;
}
.sb-cmap-pin{font-size:40px;margin-bottom:12px}
.sb-cmap-addr{font-size:20px;font-weight:700;margin-bottom:6px}
@container sbsite (max-width:767px){.sb-cmap-grid{grid-template-columns:1fr}}`,
  render(p, ctx) {
    const phone = str(p, "phone");
    const email = str(p, "email");
    const tg = str(p, "telegram");
    const wa = str(p, "whatsapp");
    const mapUrl = str(p, "mapUrl");
    const soc = [
      tg ? `<a class="sb-cmap-pill" href="${safeUrl(tg)}" target="_blank" rel="noopener">Telegram</a>` : "",
      wa ? `<a class="sb-cmap-pill" href="${safeUrl(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : "",
    ]
      .filter(Boolean)
      .join("");

    return `<section class="sb-cmap"${anchorAttr(p)}>
  <div class="sb-wrap">
    ${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}
    <div class="sb-cmap-grid">
      <div class="sb-cmap-info">
        ${phone ? `<div class="sb-cmap-item"><span>Телефон</span>${text(ctx, "a", "phone", phone, `href="tel:${esc(phone.replace(/[^\d+]/g, ""))}"`)}</div>` : ""}
        ${email ? `<div class="sb-cmap-item"><span>E-mail</span>${text(ctx, "a", "email", email, `href="mailto:${esc(email)}"`)}</div>` : ""}
        <div class="sb-cmap-item"><span>Режим работы</span>${text(ctx, "div", "hours", p.hours)}</div>
        ${soc ? `<div class="sb-cmap-soc">${soc}</div>` : ""}
      </div>
      <div class="sb-cmap-card">
        <div>
          <div class="sb-cmap-pin" aria-hidden="true">📍</div>
          ${text(ctx, "div", "address", p.address, 'class="sb-cmap-addr"', { multiline: true })}
        </div>
        ${mapUrl ? `<div><a class="sb-btn sb-btn-primary" href="${safeUrl(mapUrl)}" target="_blank" rel="noopener">Построить маршрут ↗</a></div>` : ""}
      </div>
    </div>
  </div>
</section>`;
  },
};

// ------------------------------------------------------------------ ПОДВАЛ (Footer)

export const footerColumns: BlockDefinition = {
  type: "footer_columns",
  code: "FT302",
  title: "Подвал с колонками",
  category: "footer",
  description: "Расширенный подвал: название и описание, 2 колонки ссылок, контакты и копирайт",
  fields: [
    { key: "brand", label: "Название бренда", kind: "text" },
    { key: "about", label: "Короткое описание", kind: "textarea" },
    { key: "col1Title", label: "Заголовок колонки 1", kind: "text" },
    {
      key: "col1Links",
      label: "Ссылки колонки 1",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "label", label: "Текст", kind: "text" },
        { key: "url", label: "Ссылка", kind: "url" },
      ],
    },
    { key: "col2Title", label: "Заголовок колонки 2", kind: "text" },
    {
      key: "col2Links",
      label: "Ссылки колонки 2",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "label", label: "Текст", kind: "text" },
        { key: "url", label: "Ссылка", kind: "url" },
      ],
    },
    { key: "phone", label: "Телефон", kind: "text" },
    { key: "email", label: "E-mail", kind: "text" },
    { key: "copyright", label: "Копирайт", kind: "text" },
  ],
  defaults: {
    brand: "Мой бизнес",
    about: "Качественные товары и сервис с быстрой доставкой и онлайн-оплатой.",
    col1Title: "Разделы",
    col1Links: [
      { label: "Услуги", url: "#services" },
      { label: "О нас", url: "#about" },
      { label: "Контакты", url: "#contacts" },
    ],
    col2Title: "Покупателям",
    col2Links: [
      { label: "Доставка и оплата", url: "#contacts" },
      { label: "Вопросы и ответы", url: "#faq" },
    ],
    phone: "+7 (900) 000-00-00",
    email: "hello@example.ru",
    copyright: "© 2026 Мой бизнес. Все права защищены.",
  },
  css: `
.sb-ftr2{padding:56px 0 28px;background:var(--sb-text);color:var(--sb-bg);font-size:14.5px}
.sb-ftr2-grid{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:32px;padding-bottom:36px;border-bottom:1px solid rgba(255,255,255,.12)}
.sb-ftr2-brand{font-size:20px;font-weight:800;margin-bottom:10px}
.sb-ftr2-about{opacity:.7;line-height:1.6;max-width:300px}
.sb-ftr2-coltitle{margin:0 0 12px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;opacity:.65}
.sb-ftr2-nav{display:grid;gap:8px}
.sb-ftr2 a{color:inherit;text-decoration:none;opacity:.85}
.sb-ftr2 a:hover{opacity:1}
.sb-ftr2-copy{padding-top:20px;font-size:13px;opacity:.6}
@container sbsite (max-width:767px){.sb-ftr2-grid{grid-template-columns:1fr;gap:24px}}`,
  render(p, ctx) {
    const c1 = list(p, "col1Links")
      .map((l, i) => text(ctx, "a", `col1Links.${i}.label`, l.label, `href="${safeUrl(l.url)}"`))
      .join("");
    const c2 = list(p, "col2Links")
      .map((l, i) => text(ctx, "a", `col2Links.${i}.label`, l.label, `href="${safeUrl(l.url)}"`))
      .join("");
    const phone = str(p, "phone");
    const email = str(p, "email");
    return `<footer class="sb-ftr2">
  <div class="sb-wrap">
    <div class="sb-ftr2-grid">
      <div>${text(ctx, "div", "brand", p.brand, 'class="sb-ftr2-brand"')}${text(ctx, "p", "about", p.about, 'class="sb-ftr2-about"', { multiline: true })}</div>
      <div>${text(ctx, "div", "col1Title", p.col1Title, 'class="sb-ftr2-coltitle"')}<nav class="sb-ftr2-nav">${c1}</nav></div>
      <div>${text(ctx, "div", "col2Title", p.col2Title, 'class="sb-ftr2-coltitle"')}<nav class="sb-ftr2-nav">${c2}</nav></div>
      <div><div class="sb-ftr2-coltitle">Контакты</div><div class="sb-ftr2-nav">${phone ? text(ctx, "a", "phone", phone, `href="tel:${esc(phone.replace(/[^\d+]/g, ""))}"`) : ""}${email ? text(ctx, "a", "email", email, `href="mailto:${esc(email)}"`) : ""}</div></div>
    </div>
    ${text(ctx, "div", "copyright", p.copyright, 'class="sb-ftr2-copy"')}
  </div>
</footer>`;
  },
};
