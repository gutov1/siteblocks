import { esc, list, str, text } from "../html.js";
import type { BlockDefinition } from "../types.js";
import { button, image } from "./basic.js";

function anchorAttr(p: Record<string, unknown>): string {
  return str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
}

const ANCHOR = (placeholder: string) =>
  ({ key: "anchor", label: "Якорь раздела (для ссылок меню)", kind: "text", placeholder }) as const;

export const gallery: BlockDefinition = {
  type: "gallery",
  code: "GL01",
  title: "Галерея",
  category: "media",
  description: "Сетка фотографий работ, интерьера или товаров",
  fields: [
    ANCHOR("gallery"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "images",
      label: "Изображения",
      kind: "list",
      maxItems: 12,
      itemFields: [
        { key: "image", label: "Изображение (URL)", kind: "image" },
        { key: "alt", label: "Описание (alt)", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "gallery",
    title: "Наши работы",
    images: [{ image: "", alt: "" }, { image: "", alt: "" }, { image: "", alt: "" }, { image: "", alt: "" }],
  },
  css: `
.sb-gallery{padding:var(--sb-section) 0}
.sb-gallery-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.sb-gallery-grid img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:var(--sb-radius);display:block}
@container sbsite (max-width:767px){.sb-gallery-grid{grid-template-columns:repeat(2,1fr)}}`,
  render(p, ctx) {
    const imgs = list(p, "images")
      .map((it) => `<img src="${image(it.image)}" alt="${esc(it.alt)}" loading="lazy">`)
      .join("");
    return `<section class="sb-gallery"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-gallery-grid">${imgs}</div></div></section>`;
  },
};

export const prices: BlockDefinition = {
  type: "prices",
  code: "PR01",
  title: "Цены",
  category: "content",
  description: "Прайс-лист: услуги и стоимость",
  fields: [
    ANCHOR("prices"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Позиции",
      kind: "list",
      maxItems: 20,
      itemFields: [
        { key: "name", label: "Услуга", kind: "text" },
        { key: "note", label: "Пояснение", kind: "text" },
        { key: "price", label: "Цена", kind: "text" },
      ],
    },
    { key: "note", label: "Примечание под таблицей", kind: "text" },
  ],
  defaults: {
    anchor: "prices",
    title: "Цены",
    items: [
      { name: "Консультация", note: "30 минут", price: "Бесплатно" },
      { name: "Базовая услуга", note: "1 час", price: "1 500 ₽" },
      { name: "Комплекс", note: "2 часа", price: "2 700 ₽" },
    ],
    note: "Точную стоимость уточняйте по телефону",
  },
  css: `
.sb-prices{padding:var(--sb-section) 0}
.sb-prices .sb-wrap{max-width:820px}
.sb-price-row{display:flex;align-items:baseline;gap:16px;padding:18px 0;border-bottom:1px solid rgba(0,0,0,.1)}
.sb-price-name{font-weight:600;font-size:18px}
.sb-price-note{opacity:.65;font-size:15px;margin-right:auto}
.sb-price-value{font-weight:700;font-size:18px;color:var(--sb-primary);white-space:nowrap}
.sb-prices-note{opacity:.65;margin-top:16px;font-size:15px}
@container sbsite (max-width:767px){.sb-price-row{flex-wrap:wrap;gap:4px 12px}}`,
  render(p, ctx) {
    const rows = list(p, "items")
      .map(
        (it, i) =>
          `<div class="sb-price-row">${text(ctx, "div", `items.${i}.name`, it.name, 'class="sb-price-name"')}${text(ctx, "div", `items.${i}.note`, it.note, 'class="sb-price-note"')}${text(ctx, "div", `items.${i}.price`, it.price, 'class="sb-price-value"')}</div>`,
      )
      .join("");
    const note = str(p, "note") ? text(ctx, "p", "note", p.note, 'class="sb-prices-note"') : "";
    return `<section class="sb-prices"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${rows}${note}</div></section>`;
  },
};

export const steps: BlockDefinition = {
  type: "steps",
  code: "ST01",
  title: "Этапы работы",
  category: "content",
  description: "Пронумерованные шаги: как проходит работа с клиентом",
  fields: [
    ANCHOR("steps"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Шаги",
      kind: "list",
      maxItems: 6,
      itemFields: [
        { key: "title", label: "Заголовок шага", kind: "text" },
        { key: "text", label: "Описание", kind: "textarea" },
      ],
    },
  ],
  defaults: {
    anchor: "steps",
    title: "Как мы работаем",
    items: [
      { title: "Заявка", text: "Оставьте заявку на сайте или позвоните" },
      { title: "Консультация", text: "Обсудим задачу и подберем решение" },
      { title: "Результат", text: "Выполним работу в оговоренный срок" },
    ],
  },
  css: `
.sb-steps{padding:var(--sb-section) 0}
.sb-steps-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:32px;counter-reset:step;list-style:none;margin:0;padding:0}
.sb-steps-list li{counter-increment:step}
.sb-steps-list li::before{content:counter(step);display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--sb-primary);color:#fff;font-weight:700;margin-bottom:16px}
.sb-steps-list h3{margin:0 0 6px;font-size:19px}
.sb-steps-list p{margin:0;opacity:.8}`,
  render(p, ctx) {
    const items = list(p, "items")
      .map((it, i) => `<li>${text(ctx, "h3", `items.${i}.title`, it.title)}${text(ctx, "p", `items.${i}.text`, it.text, "", { multiline: true })}</li>`)
      .join("");
    return `<section class="sb-steps"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<ol class="sb-steps-list">${items}</ol></div></section>`;
  },
};

export const testimonials: BlockDefinition = {
  type: "testimonials",
  code: "TS01",
  title: "Отзывы",
  category: "content",
  description: "Отзывы клиентов с именами",
  fields: [
    ANCHOR("reviews"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Отзывы",
      kind: "list",
      maxItems: 9,
      itemFields: [
        { key: "text", label: "Текст отзыва", kind: "textarea" },
        { key: "name", label: "Имя", kind: "text" },
        { key: "role", label: "Кто это", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "reviews",
    title: "Отзывы клиентов",
    items: [
      { text: "Все сделали быстро и аккуратно, буду обращаться снова!", name: "Анна", role: "клиент" },
      { text: "Отличный сервис и приятные цены. Рекомендую друзьям.", name: "Игорь", role: "постоянный клиент" },
    ],
  },
  css: `
.sb-testimonials{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-testimonials-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
.sb-quote{margin:0;background:var(--sb-bg);border-radius:var(--sb-radius);padding:28px}
.sb-quote p{margin:0 0 16px;font-size:17px;line-height:1.6}
.sb-quote footer{font-weight:600}
.sb-quote footer span{font-weight:400;opacity:.65}`,
  render(p, ctx) {
    const items = list(p, "items")
      .map(
        (it, i) =>
          `<blockquote class="sb-quote">${text(ctx, "p", `items.${i}.text`, it.text, "", { multiline: true })}<footer>${text(ctx, "span", `items.${i}.name`, it.name, 'style="font-weight:600;opacity:1"')}${str(it, "role") || ctx.mode === "editor" ? `, ${text(ctx, "span", `items.${i}.role`, it.role)}` : ""}</footer></blockquote>`,
      )
      .join("");
    return `<section class="sb-testimonials"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-testimonials-grid">${items}</div></div></section>`;
  },
};

export const faq: BlockDefinition = {
  type: "faq",
  code: "FQ01",
  title: "Вопросы и ответы",
  category: "content",
  description: "Раскрывающиеся ответы на частые вопросы",
  fields: [
    ANCHOR("faq"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Вопросы",
      kind: "list",
      maxItems: 15,
      itemFields: [
        { key: "q", label: "Вопрос", kind: "text" },
        { key: "a", label: "Ответ", kind: "textarea" },
      ],
    },
  ],
  defaults: {
    anchor: "faq",
    title: "Частые вопросы",
    items: [
      { q: "Как записаться?", a: "Оставьте заявку на сайте или позвоните нам — мы перезвоним в течение часа." },
      { q: "Можно ли оплатить картой?", a: "Да, принимаем карты и переводы по СБП." },
    ],
  },
  css: `
.sb-faq{padding:var(--sb-section) 0}
.sb-faq .sb-wrap{max-width:820px}
.sb-faq details{border-bottom:1px solid rgba(0,0,0,.1);padding:18px 0}
.sb-faq summary{cursor:pointer;font-weight:600;font-size:18px;list-style-position:outside}
.sb-faq details p{margin:12px 0 0;opacity:.85;line-height:1.6}`,
  render(p, ctx) {
    // в редакторе ответы раскрыты, чтобы их можно было редактировать прямо на холсте
    const open = ctx.mode === "editor" ? " open" : "";
    const items = list(p, "items")
      .map((it, i) => `<details${open}>${text(ctx, "summary", `items.${i}.q`, it.q)}${text(ctx, "p", `items.${i}.a`, it.a, "", { multiline: true })}</details>`)
      .join("");
    return `<section class="sb-faq"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${items}</div></section>`;
  },
};

export const team: BlockDefinition = {
  type: "team",
  code: "TM01",
  title: "Команда",
  category: "content",
  description: "Сотрудники с фотографиями и должностями",
  fields: [
    ANCHOR("team"),
    { key: "title", label: "Заголовок", kind: "text" },
    {
      key: "items",
      label: "Сотрудники",
      kind: "list",
      maxItems: 12,
      itemFields: [
        { key: "photo", label: "Фото (URL)", kind: "image" },
        { key: "name", label: "Имя", kind: "text" },
        { key: "role", label: "Должность", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "team",
    title: "Наша команда",
    items: [
      { photo: "", name: "Мария Иванова", role: "Руководитель" },
      { photo: "", name: "Алексей Петров", role: "Специалист" },
      { photo: "", name: "Елена Смирнова", role: "Администратор" },
    ],
  },
  css: `
.sb-team{padding:var(--sb-section) 0}
.sb-team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:32px;text-align:center}
.sb-team-grid img{width:160px;height:160px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 16px}
.sb-team-grid h3{margin:0 0 4px;font-size:18px}
.sb-team-grid p{margin:0;opacity:.65}`,
  render(p, ctx) {
    const items = list(p, "items")
      .map(
        (it, i) =>
          `<div><img src="${image(it.photo)}" alt="${esc(it.name)}" loading="lazy">${text(ctx, "h3", `items.${i}.name`, it.name)}${text(ctx, "p", `items.${i}.role`, it.role)}</div>`,
      )
      .join("");
    return `<section class="sb-team"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}<div class="sb-team-grid">${items}</div></div></section>`;
  },
};

export const cta: BlockDefinition = {
  type: "cta",
  code: "CT01",
  title: "Призыв к действию",
  category: "cover",
  description: "Яркая полоса с заголовком и кнопкой",
  fields: [
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Текст", kind: "textarea" },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "buttonUrl", label: "Ссылка кнопки", kind: "url" },
  ],
  defaults: {
    title: "Готовы начать?",
    text: "Оставьте заявку — ответим в течение 15 минут",
    buttonText: "Оставить заявку",
    buttonUrl: "#contacts",
  },
  css: `
.sb-cta{padding:calc(var(--sb-section)*.8) 0;background:var(--sb-primary);color:#fff;text-align:center}
.sb-cta h2{font-size:32px;margin:0 0 12px}
.sb-cta p{margin:0 0 28px;opacity:.9;font-size:18px}
.sb-cta .sb-btn-primary{background:#fff;color:var(--sb-primary)}`,
  render(p, ctx) {
    return `<section class="sb-cta"><div class="sb-wrap">${text(ctx, "h2", "title", p.title)}${text(ctx, "p", "text", p.text, "", { multiline: true })}${button(ctx, "buttonText", str(p, "buttonText"), str(p, "buttonUrl"))}</div></section>`;
  },
};

const FIELD_TYPES = [
  { value: "text", label: "Строка" },
  { value: "tel", label: "Телефон" },
  { value: "email", label: "E-mail" },
  { value: "textarea", label: "Многострочный текст" },
];

/**
 * Форма заявки (UC-10, UC-13). Отправляет данные на API платформы, поэтому работает и на
 * опубликованном, и на экспортированном сайте. Согласие на обработку ПДн добавляется
 * всегда (FR10-2), скрытое поле website — ловушка для спам-ботов (FR13-2).
 */
export const form: BlockDefinition = {
  type: "form",
  code: "BF502N",
  title: "Форма заявки",
  category: "forms",
  description: "Поля для имени, телефона и сообщения; заявки приходят владельцу сайта",
  fields: [
    ANCHOR("form"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "text", label: "Пояснение", kind: "textarea" },
    {
      key: "fields",
      label: "Поля формы",
      kind: "list",
      maxItems: 8,
      itemFields: [
        { key: "label", label: "Подпись поля", kind: "text" },
        { key: "type", label: "Тип", kind: "select", options: FIELD_TYPES },
        { key: "required", label: "Обязательное", kind: "toggle" },
      ],
    },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
    { key: "successText", label: "Сообщение после отправки", kind: "text" },
  ],
  defaults: {
    anchor: "form",
    title: "Оставьте заявку",
    text: "Мы перезвоним в течение 15 минут в рабочее время",
    fields: [
      { label: "Имя", type: "text", required: true },
      { label: "Телефон", type: "tel", required: true },
      { label: "Комментарий", type: "textarea", required: false },
    ],
    buttonText: "Отправить",
    successText: "Спасибо! Заявка отправлена, мы скоро свяжемся с вами.",
  },
  css: `
.sb-form{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-form .sb-wrap{max-width:560px}
.sb-form form{display:grid;gap:16px;margin-top:24px}
.sb-form label{display:grid;gap:6px;font-size:15px;font-weight:500}
.sb-form input,.sb-form textarea{font:inherit;padding:12px 14px;border:1px solid rgba(0,0,0,.18);border-radius:calc(var(--sb-radius)/1.5);background:var(--sb-bg);color:var(--sb-text)}
.sb-form textarea{min-height:110px;resize:vertical}
.sb-form .sb-consent{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:14px;opacity:.85}
.sb-form .sb-consent input{margin-top:3px}
.sb-form .sb-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.sb-form .sb-form-msg{padding:14px;border-radius:calc(var(--sb-radius)/1.5);background:var(--sb-bg)}
.sb-form .sb-form-msg[hidden]{display:none}`,
  render(p, ctx) {
    const fields = list(p, "fields")
      .map((f, i) => {
        const type = FIELD_TYPES.some((t) => t.value === f.type) ? String(f.type) : "text";
        const name = `f${i}`;
        const req = f.required ? " required" : "";
        const control =
          type === "textarea"
            ? `<textarea name="${name}"${req}></textarea>`
            : `<input type="${type}" name="${name}"${req}${type === "tel" ? ' autocomplete="tel"' : ""}>`;
        return `<label>${text(ctx, "span", `fields.${i}.label`, f.label)}${f.required ? " *" : ""}${control}</label>`;
      })
      .join("");
    const action = ctx.formEndpoint && ctx.siteId ? `${ctx.formEndpoint}/${esc(ctx.siteId)}` : "#";
    return `<section class="sb-form"${anchorAttr(p)}><div class="sb-wrap">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${text(ctx, "p", "text", p.text, "", { multiline: true })}<form method="post" action="${action}" data-sb-form data-success="${esc(p.successText)}"><input type="hidden" name="_block" value="${esc(ctx.blockId ?? "")}"><div class="sb-hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></div>${fields}<label class="sb-consent"><input type="checkbox" name="_consent" required><span>Я согласен на обработку персональных данных</span></label>${text(ctx, "button", "buttonText", p.buttonText, 'class="sb-btn sb-btn-primary" type="submit"')}<div class="sb-form-msg" role="status" hidden></div></form></div></section>`;
  },
};

