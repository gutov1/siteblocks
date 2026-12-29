import { esc, list, str, text } from "../html.js";
import type { BlockDefinition, RenderContext } from "../types.js";
import { image } from "./basic.js";

function anchorAttr(p: Record<string, unknown>): string {
  return str(p, "anchor") ? ` id="${esc(str(p, "anchor"))}"` : "";
}

const ANCHOR = (placeholder: string) =>
  ({ key: "anchor", label: "Якорь раздела (для ссылок меню)", kind: "text", placeholder }) as const;

export const catalog: BlockDefinition = {
  type: "catalog",
  code: "ST350",
  title: "Витрина товаров и меню",
  category: "commerce",
  description: "Сетка товаров или блюд с фильтрацией по категориям, ценами и кнопками добавления в корзину",
  fields: [
    ANCHOR("catalog"),
    { key: "title", label: "Заголовок витрины", kind: "text" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    { key: "categories", label: "Категории через запятую (напр: Все, Кофе, Выпечка)", kind: "text" },
    {
      key: "buttonStyle",
      label: "Вид кнопки покупки",
      kind: "select",
      options: [
        { value: "plus", label: "Круглый плюс (+) — стиль кофейни" },
        { value: "button", label: "Кнопка «В корзину» — стиль магазина" },
      ],
    },
    {
      key: "items",
      label: "Товары и позиции меню",
      kind: "list",
      maxItems: 24,
      itemFields: [
        { key: "image", label: "Изображение товара (URL)", kind: "image" },
        { key: "badge", label: "Бейдж (напр. «Хит», «New», «-20%»)", kind: "text" },
        { key: "category", label: "Категория (напр. Кофе, Выпечка, Футболки)", kind: "text" },
        { key: "name", label: "Название товара", kind: "text" },
        { key: "desc", label: "Описание / состав / размеры", kind: "text" },
        { key: "price", label: "Цена (например, 290 ₽ или 3 990 ₽)", kind: "text" },
        { key: "oldPrice", label: "Старая цена (со скидкой, напр. 350 ₽)", kind: "text" },
        { key: "buttonText", label: "Текст кнопки (для стиля магазина)", kind: "text" },
      ],
    },
  ],
  defaults: {
    anchor: "catalog",
    title: "Наше меню и товары",
    subtitle: "Свежие ингредиенты, авторские рецепты и быстрая доставка",
    categories: "Все, Кофе, Выпечка, Десерты",
    buttonStyle: "plus",
    items: [
      {
        image: "https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=600&q=80",
        badge: "Хит",
        category: "Кофе",
        name: "Caffè Latte",
        desc: "Двойной шот эспрессо с воздушным вспененным молоком, 350 мл",
        price: "290 ₽",
        oldPrice: "340 ₽",
        buttonText: "В корзину",
      },
      {
        image: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80",
        badge: "Свежее",
        category: "Выпечка",
        name: "Шоколадный круассан",
        desc: "Хрустящее слоеное тесто на сливочном масле с темным шоколадом",
        price: "240 ₽",
        oldPrice: "",
        buttonText: "В корзину",
      },
      {
        image: "https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80",
        badge: "New",
        category: "Кофе",
        name: "Айс-латте Карамель",
        desc: "Освежающий холодный кофе с карамельным сиропом и кубиками льда",
        price: "320 ₽",
        oldPrice: "380 ₽",
        buttonText: "В корзину",
      },
      {
        image: "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=600&q=80",
        badge: "Десерт",
        category: "Десерты",
        name: "Черничный чизкейк",
        desc: "Нежный сливочный чизкейк Нью-Йорк с ягодами свежей черники",
        price: "350 ₽",
        buttonText: "В корзину",
      },
    ],
  },
  css: `
.sb-catalog{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-catalog-head{text-align:center;max-width:720px;margin:0 auto 36px}
.sb-catalog-subtitle{margin-top:10px;opacity:.75;font-size:17px;line-height:1.5}
.sb-catalog-cats{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin:0 0 32px}
.sb-cat-chip{
  border:1px solid rgba(0,0,0,.1);background:var(--sb-surface);color:inherit;
  padding:8px 18px;border-radius:999px;font:inherit;font-size:14px;font-weight:600;
  cursor:pointer;transition:all .18s ease;
}
.sb-cat-chip:hover{border-color:var(--sb-primary);color:var(--sb-primary)}
.sb-cat-chip.sb-active{background:var(--sb-primary);color:#fff;border-color:var(--sb-primary);box-shadow:0 3px 10px rgba(0,0,0,.15)}

.sb-catalog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px}
.sb-product-card{
  background:var(--sb-surface);border:1px solid rgba(0,0,0,.08);border-radius:var(--sb-radius);
  overflow:hidden;display:flex;flex-direction:column;position:relative;
  transition:transform .2s ease,box-shadow .2s ease;
}
.sb-product-card:hover{transform:translateY(-4px);box-shadow:0 12px 30px -4px rgba(0,0,0,.1)}
.sb-product-media{position:relative;aspect-ratio:4/3;background:#f1f5f9;overflow:hidden}
.sb-product-img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .3s ease}
.sb-product-card:hover .sb-product-img{transform:scale(1.04)}
.sb-product-badge{
  position:absolute;top:10px;left:10px;font-size:11px;font-weight:700;letter-spacing:.02em;
  background:var(--sb-primary);color:#fff;padding:3px 10px;border-radius:999px;
  box-shadow:0 2px 6px rgba(0,0,0,.15);z-index:2;
}
.sb-product-body{padding:18px 20px;display:flex;flex-direction:column;flex:1}
.sb-product-name{margin:0 0 6px;font-size:18px;font-weight:700;line-height:1.3}
.sb-product-desc{margin:0 0 16px;opacity:.7;font-size:13.5px;line-height:1.5;flex:1}
.sb-product-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:auto;padding-top:12px;border-top:1px solid rgba(0,0,0,.06)}
.sb-product-prices{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.sb-product-price{font-size:20px;font-weight:800;color:var(--sb-primary);white-space:nowrap}
.sb-product-old-price{font-size:14px;color:#94a3b8;text-decoration:line-through;font-weight:500;white-space:nowrap}
.sb-product-btn{padding:9px 18px;font-size:14px;font-weight:600;border-radius:calc(var(--sb-radius)/1.5);border:0;cursor:pointer}
.sb-product-media{position:relative;aspect-ratio:4/3;background:#f1f5f9;overflow:hidden;cursor:pointer}
.sb-product-name{margin:0 0 6px;font-size:18px;font-weight:700;line-height:1.3;cursor:pointer}
.sb-product-plus-btn{
  width:38px;height:38px;border-radius:50%;display:grid;place-items:center;
  background:var(--sb-primary);color:#fff;font-size:20px;font-weight:700;border:0;
  cursor:pointer;transition:transform .15s ease,box-shadow .15s ease;box-shadow:0 3px 8px rgba(0,0,0,.15);
}
.sb-product-plus-btn:hover{transform:scale(1.1);box-shadow:0 6px 14px rgba(0,0,0,.2)}
`,
  render(p, ctx) {
    const items = list(p, "items");
    const isPlus = str(p, "buttonStyle") === "plus";
    const defaultBtn = str(p, "buttonText") || "В корзину";

    const rawCats = str(p, "categories");
    const catList = rawCats
      ? rawCats.split(",").map((c) => c.trim()).filter(Boolean)
      : [];

    const catChips =
      catList.length > 0
        ? `<div class="sb-catalog-cats" role="tablist">` +
          catList
            .map(
              (cat, idx) =>
                `<button type="button" class="sb-cat-chip${idx === 0 ? " sb-active" : ""}" data-category="${esc(cat)}">${esc(cat)}</button>`,
            )
            .join("") +
          `</div>`
        : "";

    const cards = items
      .map((it, i) => {
        const badge = str(it, "badge") ? `<span class="sb-product-badge">${esc(it.badge)}</span>` : "";
        const imgSrc = image(it.image);
        const nameVal = str(it, "name");
        const priceVal = str(it, "price");
        const oldPriceVal = str(it, "oldPrice");
        const catVal = str(it, "category");
        const descVal = str(it, "desc");
        const btnVal = str(it, "buttonText") || defaultBtn;

        const actionBtn =
          ctx.mode === "editor"
            ? isPlus
              ? `<div class="sb-product-plus-btn">+</div>`
              : `<div class="sb-btn sb-btn-primary sb-product-btn">${text(ctx, "span", `items.${i}.buttonText`, btnVal)}</div>`
            : isPlus
              ? `<button type="button" class="sb-product-plus-btn sb-add-cart-btn" data-item-name="${esc(nameVal)}" data-item-price="${esc(priceVal)}" data-item-image="${esc(imgSrc)}" aria-label="Добавить ${esc(nameVal)} в корзину">+</button>`
              : `<button type="button" class="sb-btn sb-btn-primary sb-product-btn sb-add-cart-btn" data-item-name="${esc(nameVal)}" data-item-price="${esc(priceVal)}" data-item-image="${esc(imgSrc)}">${esc(btnVal)}</button>`;

        const oldPriceHtml = oldPriceVal ? `<span class="sb-product-old-price">${esc(oldPriceVal)}</span>` : "";

        return `<article class="sb-product-card" data-product-cat="${esc(catVal)}" data-product-name="${esc(nameVal)}" data-product-price="${esc(priceVal)}" data-product-old-price="${esc(oldPriceVal)}" data-product-image="${esc(imgSrc)}" data-product-desc="${esc(descVal)}" data-product-badge="${esc(str(it, "badge"))}">
  <div class="sb-product-media sb-product-view-trigger">
    <img src="${imgSrc}" alt="${esc(nameVal)}" class="sb-product-img" loading="lazy">
    ${badge}
  </div>
  <div class="sb-product-body">
    ${text(ctx, "h3", `items.${i}.name`, it.name, 'class="sb-product-name sb-product-view-trigger"')}
    ${text(ctx, "p", `items.${i}.desc`, it.desc, 'class="sb-product-desc"')}
    <div class="sb-product-footer">
      <div class="sb-product-prices">
        ${text(ctx, "div", `items.${i}.price`, it.price, 'class="sb-product-price"')}
        ${oldPriceHtml}
      </div>
      ${actionBtn}
    </div>
  </div>
</article>`;
      })
      .join("");

    const subtitle = str(p, "subtitle") ? text(ctx, "p", "subtitle", p.subtitle, 'class="sb-catalog-subtitle"', { multiline: true }) : "";

    return `<section class="sb-catalog"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-catalog-head">
      ${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}
      ${subtitle}
    </div>
    ${catChips}
    <div class="sb-catalog-grid">
      ${cards}
    </div>
  </div>
</section>`;
  },
};

function cartActionBtn(
  ctx: RenderContext,
  fieldPath: string,
  label: string,
  item: { name: string; price: string; image: string },
  cls = "sb-btn sb-btn-primary sb-product-btn",
): string {
  if (ctx.mode === "editor") {
    return `<div class="${cls}">${text(ctx, "span", fieldPath, label)}</div>`;
  }
  return `<button type="button" class="${cls} sb-add-cart-btn" data-item-name="${esc(item.name)}" data-item-price="${esc(item.price)}" data-item-image="${esc(item.image)}">${esc(label)}</button>`;
}

export const productCard: BlockDefinition = {
  type: "product_card",
  code: "ST200",
  title: "Карточка товара (1 товар)",
  category: "commerce",
  description: "Выделенный товар с большим фото, описанием, старой ценой и кнопкой в корзину",
  fields: [
    ANCHOR("product"),
    { key: "image", label: "Фото товара (URL)", kind: "image" },
    { key: "badge", label: "Бейдж (напр. «Хит продаж»)", kind: "text" },
    { key: "category", label: "Категория", kind: "text" },
    { key: "title", label: "Название товара", kind: "text" },
    { key: "price", label: "Цена (например, 4 990 ₽)", kind: "text" },
    { key: "oldPrice", label: "Старая цена (необязательно)", kind: "text" },
    { key: "desc", label: "Описание товара и состав", kind: "textarea" },
    { key: "note", label: "Дополнительная заметка (доставка, гарантия)", kind: "text" },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
  ],
  defaults: {
    anchor: "product",
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
    badge: "Хит продаж",
    category: "Аксессуары",
    title: "Минималистичные часы Classic",
    price: "6 990 ₽",
    oldPrice: "8 500 ₽",
    desc: "Корпус из матовой нержавеющей стали, сапфировое стекло и японский кварцевый механизм. Ремешок из натуральной кожи с быстрой заменой.",
    note: "Бесплатная доставка от 3 000 ₽ · Гарантия 2 года",
    buttonText: "Добавить в корзину",
  },
  css: `
.sb-pcard{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-pcard-box{
  display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center;
  background:var(--sb-surface);border:1px solid rgba(0,0,0,.08);border-radius:var(--sb-radius);
  padding:32px;
}
.sb-pcard-media{position:relative;aspect-ratio:4/3;border-radius:calc(var(--sb-radius)*.75);overflow:hidden;background:#f1f5f9;cursor:pointer}
.sb-pcard-media img{width:100%;height:100%;object-fit:cover;display:block}
.sb-pcard-cat{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;opacity:.6;margin-bottom:8px}
.sb-pcard-info h2{font-size:clamp(26px,3vw,36px);line-height:1.15;margin:0 0 14px;cursor:pointer}
.sb-pcard-prices{display:flex;align-items:baseline;gap:14px;margin-bottom:18px}
.sb-pcard-prices .sb-product-price{font-size:28px;font-weight:800;color:var(--sb-primary)}
.sb-pcard-prices .sb-product-old-price{font-size:18px}
.sb-pcard-desc{font-size:16px;line-height:1.65;opacity:.85;margin:0 0 24px}
.sb-pcard-actions{display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.sb-pcard-note{font-size:13px;opacity:.65}
@container sbsite (max-width:767px){.sb-pcard-box{grid-template-columns:1fr;gap:24px;padding:20px}}`,
  render(p, ctx) {
    const imgSrc = image(p.image);
    const title = str(p, "title");
    const price = str(p, "price");
    const oldPrice = str(p, "oldPrice");
    const badge = str(p, "badge");
    const cat = str(p, "category");
    const desc = str(p, "desc");
    const note = str(p, "note");
    const btnText = str(p, "buttonText") || "Добавить в корзину";

    return `<section class="sb-pcard"${anchorAttr(p)}>
  <div class="sb-wrap">
    <article class="sb-product-card sb-pcard-box" style="transform:none;box-shadow:none" data-product-cat="${esc(cat)}" data-product-name="${esc(title)}" data-product-price="${esc(price)}" data-product-old-price="${esc(oldPrice)}" data-product-image="${esc(imgSrc)}" data-product-desc="${esc(desc)}" data-product-badge="${esc(badge)}">
      <div class="sb-pcard-media sb-product-view-trigger">
        <img src="${imgSrc}" alt="${esc(title)}" loading="lazy">
        ${badge ? `<span class="sb-product-badge">${esc(badge)}</span>` : ""}
      </div>
      <div class="sb-pcard-info">
        ${cat ? `<div class="sb-pcard-cat">${text(ctx, "span", "category", cat)}</div>` : ""}
        ${text(ctx, "h2", "title", title, 'class="sb-product-view-trigger"')}
        <div class="sb-pcard-prices">
          ${text(ctx, "div", "price", price, 'class="sb-product-price"')}
          ${oldPrice ? `<span class="sb-product-old-price">${esc(oldPrice)}</span>` : ""}
        </div>
        ${text(ctx, "p", "desc", desc, 'class="sb-pcard-desc"', { multiline: true })}
        <div class="sb-pcard-actions">
          ${cartActionBtn(ctx, "buttonText", btnText, { name: title, price, image: imgSrc }, "sb-btn sb-btn-primary")}
          ${note ? text(ctx, "div", "note", note, 'class="sb-pcard-note"') : ""}
        </div>
      </div>
    </article>
  </div>
</section>`;
  },
};

export const productList: BlockDefinition = {
  type: "product_list",
  code: "ST110",
  title: "Список товаров (строки с заказом)",
  category: "commerce",
  description: "Компактное меню или перечень товаров в виде строк с фото и кнопкой быстрого заказа",
  fields: [
    ANCHOR("menu"),
    { key: "title", label: "Заголовок раздела", kind: "text" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    {
      key: "items",
      label: "Позиции",
      kind: "list",
      maxItems: 20,
      itemFields: [
        { key: "name", label: "Название", kind: "text" },
        { key: "desc", label: "Состав / описание", kind: "text" },
        { key: "price", label: "Цена (например, 490 ₽)", kind: "text" },
        { key: "oldPrice", label: "Старая цена", kind: "text" },
        { key: "image", label: "Фото (URL)", kind: "image" },
      ],
    },
  ],
  defaults: {
    anchor: "menu",
    title: "Меню и позиции для заказа",
    subtitle: "Нажмите «+» напротив нужной позиции, чтобы добавить её в заказ",
    items: [
      {
        name: "Боул с лососем и авокадо",
        desc: "Свежий лосось, рис, бобы эдамаме, спелый авокадо и кунжутный соус · 340 г",
        price: "690 ₽",
        oldPrice: "",
        image: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80",
      },
      {
        name: "Паста Карбонара",
        desc: "Спагетти аль денте, хрустящий бекон, соус на основе сливок и пармезана · 320 г",
        price: "560 ₽",
        oldPrice: "640 ₽",
        image: "https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=400&q=80",
      },
      {
        name: "Фирменный лимонад «Маракуйя»",
        desc: "Освежающий авторский лимонад с пюре маракуйи и мятой · 400 мл",
        price: "320 ₽",
        oldPrice: "",
        image: "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=400&q=80",
      },
    ],
  },
  css: `
.sb-plist{padding:var(--sb-section) 0;background:var(--sb-bg)}
.sb-plist-head{max-width:760px;margin-bottom:28px}
.sb-plist-sub{opacity:.75;margin-top:8px;font-size:16px}
.sb-plist-items{display:grid;gap:14px}
.sb-plist-row{
  display:flex;align-items:center;gap:18px;padding:16px 20px;
  background:var(--sb-surface);border:1px solid rgba(0,0,0,.08);border-radius:var(--sb-radius);
  transition:box-shadow .18s ease,border-color .18s ease;
}
.sb-plist-row:hover{box-shadow:0 6px 20px rgba(0,0,0,.06);border-color:rgba(0,0,0,.15)}
.sb-plist-thumb{width:76px;height:76px;border-radius:calc(var(--sb-radius)*.65);object-fit:cover;flex-shrink:0;background:#e2e8f0;cursor:pointer}
.sb-plist-main{flex:1;min-width:0}
.sb-plist-main h3{margin:0 0 4px;font-size:17px;font-weight:700;cursor:pointer}
.sb-plist-main p{margin:0;font-size:14px;opacity:.72;line-height:1.45}
.sb-plist-right{display:flex;align-items:center;gap:16px;flex-shrink:0}
.sb-plist-prices{text-align:right}
.sb-plist-prices .sb-product-price{font-size:18px}
.sb-plist-prices .sb-product-old-price{display:block;font-size:13px}
@container sbsite (max-width:767px){.sb-plist-row{flex-wrap:wrap}.sb-plist-right{width:100%;justify-content:space-between}}`,
  render(p, ctx) {
    const items = list(p, "items")
      .map((it, i) => {
        const nameVal = str(it, "name");
        const priceVal = str(it, "price");
        const oldVal = str(it, "oldPrice");
        const descVal = str(it, "desc");
        const imgSrc = image(it.image);
        const btn =
          ctx.mode === "editor"
            ? `<div class="sb-product-plus-btn">+</div>`
            : `<button type="button" class="sb-product-plus-btn sb-add-cart-btn" data-item-name="${esc(nameVal)}" data-item-price="${esc(priceVal)}" data-item-image="${esc(imgSrc)}" aria-label="Добавить ${esc(nameVal)} в корзину">+</button>`;

        return `<article class="sb-product-card sb-plist-row" style="transform:none;flex-direction:row" data-product-name="${esc(nameVal)}" data-product-price="${esc(priceVal)}" data-product-old-price="${esc(oldVal)}" data-product-image="${esc(imgSrc)}" data-product-desc="${esc(descVal)}">
  <img src="${imgSrc}" alt="${esc(nameVal)}" class="sb-plist-thumb sb-product-view-trigger" loading="lazy">
  <div class="sb-plist-main">
    ${text(ctx, "h3", `items.${i}.name`, it.name, 'class="sb-product-view-trigger"')}
    ${text(ctx, "p", `items.${i}.desc`, it.desc)}
  </div>
  <div class="sb-plist-right">
    <div class="sb-plist-prices">
      ${text(ctx, "div", `items.${i}.price`, it.price, 'class="sb-product-price"')}
      ${oldVal ? `<span class="sb-product-old-price">${esc(oldVal)}</span>` : ""}
    </div>
    ${btn}
  </div>
</article>`;
      })
      .join("");

    const sub = str(p, "subtitle") ? text(ctx, "p", "subtitle", p.subtitle, 'class="sb-plist-sub"', { multiline: true }) : "";
    return `<section class="sb-plist"${anchorAttr(p)}><div class="sb-wrap"><div class="sb-plist-head">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${sub}</div><div class="sb-plist-items">${items}</div></div></section>`;
  },
};

export const pricingPlans: BlockDefinition = {
  type: "pricing_plans",
  code: "TP201",
  title: "Тарифы и пакеты (с оплатой)",
  category: "commerce",
  description: "Сравнительные карточки тарифов или абонементов с кнопкой добавления в заказ",
  fields: [
    ANCHOR("tariffs"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "subtitle", label: "Подзаголовок", kind: "textarea" },
    {
      key: "items",
      label: "Тарифы",
      kind: "list",
      maxItems: 4,
      itemFields: [
        { key: "name", label: "Название пакета", kind: "text" },
        { key: "badge", label: "Метка (напр. «Популярный»)", kind: "text" },
        { key: "price", label: "Стоимость (например, 4 900 ₽)", kind: "text" },
        { key: "period", label: "Пояснение (напр. «в месяц»)", kind: "text" },
        { key: "features", label: "Что включено (с новой строки)", kind: "textarea" },
        { key: "buttonText", label: "Текст кнопки", kind: "text" },
        { key: "highlighted", label: "Выделить цветом", kind: "toggle" },
      ],
    },
  ],
  defaults: {
    anchor: "tariffs",
    title: "Тарифы и пакеты услуг",
    subtitle: "Выберите подходящий вариант и оплатите онлайн картой или через СБП",
    items: [
      {
        name: "Базовый",
        badge: "",
        price: "3 500 ₽",
        period: "разовый заказ",
        features: "Консультация специалиста\nБазовый пакет документов\nПоддержка в чате 7 дней",
        buttonText: "Выбрать",
        highlighted: false,
      },
      {
        name: "Оптимальный",
        badge: "Хит выбора",
        price: "7 900 ₽",
        period: "под ключ",
        features: "Всё из тарифа «Базовый»\nПерсональный менеджер\nПриоритетное выполнение\nГарантия 12 месяцев",
        buttonText: "Выбрать и оплатить",
        highlighted: true,
      },
      {
        name: "Премиум",
        badge: "",
        price: "14 900 ₽",
        period: "полный пакет",
        features: "Индивидуальный проект\nБезлимитные правки\nЛичное сопровождение 24/7\nРасширенная гарантия",
        buttonText: "Выбрать",
        highlighted: false,
      },
    ],
  },
  css: `
.sb-plans{padding:var(--sb-section) 0;background:var(--sb-surface)}
.sb-plans-head{text-align:center;max-width:680px;margin:0 auto 40px}
.sb-plans-sub{margin-top:8px;opacity:.75;font-size:17px}
.sb-plans-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;align-items:stretch}
.sb-plan{
  background:var(--sb-bg);border:1px solid rgba(0,0,0,.08);border-radius:var(--sb-radius);
  padding:32px 26px;display:flex;flex-direction:column;position:relative;
}
.sb-plan.is-hit{border:2px solid var(--sb-primary);box-shadow:0 16px 36px rgba(7,115,242,.12)}
.sb-plan-badge{
  position:absolute;top:-12px;left:24px;background:var(--sb-primary);color:#fff;
  font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;text-transform:uppercase;letter-spacing:.04em;
}
.sb-plan h3{font-size:21px;margin:0 0 12px}
.sb-plan-price{font-size:34px;font-weight:800;color:var(--sb-primary);line-height:1.1}
.sb-plan-period{font-size:13.5px;opacity:.65;margin:4px 0 20px}
.sb-plan-list{list-style:none;margin:0 0 26px;padding:0;display:grid;gap:10px;flex:1;font-size:14.5px}
.sb-plan-list li{display:flex;gap:8px;align-items:flex-start}
.sb-plan-list li::before{content:"✓";color:var(--sb-primary);font-weight:800}
.sb-plan .sb-btn{width:100%;text-align:center}`,
  render(p, ctx) {
    const cards = list(p, "items")
      .map((it, i) => {
        const name = str(it, "name");
        const price = str(it, "price");
        const badge = str(it, "badge");
        const feats = str(it, "features")
          .split("\n")
          .map((f) => f.trim())
          .filter(Boolean)
          .map((f) => `<li>${esc(f)}</li>`)
          .join("");
        const hit = it["highlighted"] ? " is-hit" : "";
        const btnLabel = str(it, "buttonText") || "Выбрать";
        return `<div class="sb-plan${hit}">
  ${badge ? `<span class="sb-plan-badge">${esc(badge)}</span>` : ""}
  ${text(ctx, "h3", `items.${i}.name`, name)}
  ${text(ctx, "div", `items.${i}.price`, price, 'class="sb-plan-price"')}
  ${text(ctx, "div", `items.${i}.period`, str(it, "period"), 'class="sb-plan-period"')}
  <ul class="sb-plan-list">${feats}</ul>
  ${cartActionBtn(ctx, `items.${i}.buttonText`, btnLabel, { name, price, image: "" }, "sb-btn sb-btn-primary")}
</div>`;
      })
      .join("");
    const sub = str(p, "subtitle") ? text(ctx, "p", "subtitle", p.subtitle, 'class="sb-plans-sub"', { multiline: true }) : "";
    return `<section class="sb-plans"${anchorAttr(p)}><div class="sb-wrap"><div class="sb-plans-head">${text(ctx, "h2", "title", p.title, 'class="sb-h2"')}${sub}</div><div class="sb-plans-grid">${cards}</div></div></section>`;
  },
};

export const cartBanner: BlockDefinition = {
  type: "cart_banner",
  code: "ST100",
  title: "Блок корзины и онлайн-оплаты",
  category: "commerce",
  description: "Панель быстрого перехода к заказу со счетчиком товаров, промокодом и оплатой",
  fields: [
    ANCHOR("cart"),
    { key: "title", label: "Заголовок", kind: "text" },
    { key: "subtitle", label: "Описание оплаты и доставки", kind: "textarea" },
    { key: "promoHint", label: "Подсказка промокода", kind: "text" },
    { key: "buttonText", label: "Текст кнопки", kind: "text" },
  ],
  defaults: {
    anchor: "cart",
    title: "Готовы оформить заказ?",
    subtitle: "Оплата банковской картой (МИР, Visa, Mastercard) или по QR-коду через СБП без комиссии",
    promoHint: "Промокод START10 — скидка 10%",
    buttonText: "Открыть корзину и оплатить",
  },
  css: `
.sb-cartban{padding:calc(var(--sb-section)*.75) 0;background:var(--sb-bg)}
.sb-cartban-card{
  background:var(--sb-surface);border:1px solid rgba(0,0,0,.08);border-radius:var(--sb-radius);
  padding:32px;display:flex;align-items:center;justify-content:space-between;gap:28px;flex-wrap:wrap;
}
.sb-cartban-left{flex:1;min-width:260px}
.sb-cartban-promo{display:inline-block;background:rgba(7,115,242,.1);color:var(--sb-primary);font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;margin-bottom:10px}
.sb-cartban-left h2{font-size:26px;margin:0 0 8px}
.sb-cartban-left p{opacity:.75;margin:0;font-size:15px}
.sb-cartban-right{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.sb-cartban-stat{font-size:14px;opacity:.85}
.sb-cartban-stat strong{font-size:20px;color:var(--sb-primary);margin-left:6px}`,
  render(p, ctx) {
    const promo = str(p, "promoHint") ? `<div class="sb-cartban-promo">${text(ctx, "span", "promoHint", p.promoHint)}</div>` : "";
    const btnLabel = str(p, "buttonText") || "Открыть корзину";
    const btn =
      ctx.mode === "editor"
        ? `<div class="sb-btn sb-btn-primary">${text(ctx, "span", "buttonText", btnLabel)}</div>`
        : `<button type="button" class="sb-btn sb-btn-primary sb-cart-toggle">${esc(btnLabel)}</button>`;

    return `<section class="sb-cartban"${anchorAttr(p)}>
  <div class="sb-wrap">
    <div class="sb-cartban-card">
      <div class="sb-cartban-left">
        ${promo}
        ${text(ctx, "h2", "title", p.title)}
        ${text(ctx, "p", "subtitle", p.subtitle, "", { multiline: true })}
      </div>
      <div class="sb-cartban-right">
        <div class="sb-cartban-stat">В корзине: <span class="sb-cart-count">0</span> шт. <strong class="sb-cart-total">0 ₽</strong></div>
        ${btn}
      </div>
    </div>
  </div>
</section>`;
  },
};
