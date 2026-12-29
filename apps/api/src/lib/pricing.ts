import { resolveProps, type Block } from "@siteblocks/blocks";

export interface CatalogProduct {
  name: string;
  priceRub: number;
}

export interface CartItemInput {
  name: string;
  qty: number;
}

export interface PricedCartItem {
  name: string;
  qty: number;
  unitPriceRub: number;
  lineTotalRub: number;
}

export interface PromoResult {
  code: string;
  label: string;
  discountRub: number;
}

/** Извлекает цену в рублях из пользовательской строки вида «3 990 ₽», «290.50 руб», «1500 ₽/мес». */
export function parsePriceRub(raw: unknown): number {
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  // Заменяем запятую между цифрами на точку, убираем пробелы-разделители разрядов
  const normalized = s.replace(/\s+/g, "").replace(",", ".");
  const match = normalized.match(/\d+(?:\.\d{1,2})?/);
  if (!match) return 0;
  const val = Number(match[0]);
  return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : 0;
}

export function formatRub(amount: number): string {
  const rounded = Math.round(Math.max(0, amount) * 100) / 100;
  const isInt = Math.abs(rounded - Math.round(rounded)) < 0.001;
  return `${rounded.toLocaleString("ru-RU", isInt ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;
}

function normKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Собирает канонический каталог товаров со всех страниц сайта для серверной проверки цен. */
export function extractSiteCatalog(pages: { content: unknown }[]): Map<string, CatalogProduct> {
  const catalog = new Map<string, CatalogProduct>();
  const register = (rawName: unknown, rawPrice: unknown) => {
    const name = String(rawName ?? "").trim();
    const priceRub = parsePriceRub(rawPrice);
    if (!name || priceRub <= 0) return;
    catalog.set(normKey(name), { name, priceRub });
  };

  for (const page of pages) {
    const blocks = Array.isArray(page.content) ? (page.content as Block[]) : [];
    for (const block of blocks) {
      if (!block || typeof block.type !== "string") continue;
      const props = resolveProps(block);
      if (block.type === "catalog" || block.type === "product_list") {
        const items = Array.isArray(props["items"]) ? props["items"] : [];
        for (const item of items) {
          if (item && typeof item === "object") {
            const rec = item as Record<string, unknown>;
            register(rec["name"], rec["price"]);
          }
        }
      } else if (block.type === "product_card") {
        register(props["title"], props["price"]);
      } else if (block.type === "pricing_plans") {
        const plans = Array.isArray(props["plans"]) ? props["plans"] : [];
        for (const plan of plans) {
          if (plan && typeof plan === "object") {
            const rec = plan as Record<string, unknown>;
            register(rec["name"], rec["price"]);
          }
        }
      }
    }
  }
  return catalog;
}

/** Серверная проверка промокода (совпадает с правилами корзины, но не доверяет браузеру). */
export function applyPromoCode(rawPromo: string | undefined, subtotalRub: number): PromoResult | null {
  if (!rawPromo || subtotalRub <= 0) return null;
  // Клиент мог передать «START10 (-10%)» или чистый «START10»
  const code = rawPromo.trim().split(/[\s(]/)[0]?.toUpperCase() ?? "";
  if (!code) return null;

  if (code === "START10" || code === "TILDA10" || code === "SALE10") {
    const discountRub = Math.round(subtotalRub * 0.1 * 100) / 100;
    return { code, label: `${code} (-10%)`, discountRub };
  }
  if (code === "COFFEE" || code === "FORMA" || code === "BONUS") {
    const discountRub = Math.min(200, subtotalRub);
    return { code, label: `${code} (-200 ₽)`, discountRub };
  }
  return null;
}

/**
 * Разбирает строковое описание корзины («Заказ (2 поз.): Товар А, 250 г x2, Товар Б x1»)
 * для обратной совместимости с сайтами, опубликованными до появления скрытого поля `cart_items`.
 */
export function parseLegacyProductSummary(summary: string): CartItemInput[] {
  const stripped = summary.trim().replace(/^Заказ\s*\(\d+\s*поз\.\):\s*/i, "");
  if (!stripped) return [];
  const out: CartItemInput[] = [];
  const re = /(.+?)\s+x(\d+)(?:,\s*|$)/gi;
  let m: RegExpExecArray | null;
  let consumed = 0;
  while ((m = re.exec(stripped)) !== null) {
    if (m.index !== consumed) break;
    consumed = re.lastIndex;
    const name = m[1]!.trim();
    const qty = Number(m[2]);
    if (name && qty > 0) out.push({ name, qty });
  }
  return consumed === stripped.length ? out : [];
}

/**
 * Рассчитывает итоговую стоимость корзины на сервере по каталогу сайта.
 * Защищает реальные платежи от подмены цены в DevTools.
 */
export function priceCartItems(
  items: CartItemInput[],
  catalog: Map<string, CatalogProduct>,
  rawPromo?: string,
): { items: PricedCartItem[]; subtotalRub: number; promo: PromoResult | null; totalRub: number; summary: string } {
  const priced: PricedCartItem[] = [];
  for (const item of items) {
    const name = String(item.name ?? "").trim();
    const qty = Math.floor(Number(item.qty));
    if (!name || !Number.isFinite(qty) || qty < 1 || qty > 100) {
      throw new Error(`Некорректная позиция заказа: ${name || "без названия"}`);
    }
    const found = catalog.get(normKey(name));
    if (!found) {
      throw new Error(`Товар «${name}» не найден в актуальном каталоге сайта. Обновите страницу и попробуйте снова`);
    }
    const lineTotalRub = Math.round(found.priceRub * qty * 100) / 100;
    priced.push({ name: found.name, qty, unitPriceRub: found.priceRub, lineTotalRub });
  }
  if (priced.length === 0) {
    throw new Error("Корзина пуста");
  }

  const subtotalRub = Math.round(priced.reduce((acc, x) => acc + x.lineTotalRub, 0) * 100) / 100;
  const promo = applyPromoCode(rawPromo, subtotalRub);
  const totalRub = Math.max(1, Math.round((subtotalRub - (promo?.discountRub ?? 0)) * 100) / 100);
  const desc = priced.map((x) => `${x.name} x${x.qty}`).join(", ");
  const summary = `Заказ (${priced.length} поз.): ${desc}`;

  return { items: priced, subtotalRub, promo, totalRub, summary };
}

/**
 * Распределяет итоговую сумму с учётом скидки по позициям для чека 54-ФЗ (в копейках),
 * чтобы сумма всех строк чека совпадала с суммой платежа до копейки.
 */
export function buildReceiptItems(
  items: PricedCartItem[],
  totalRub: number,
): { description: string; quantity: string; amount: { value: string; currency: "RUB" }; vat_code: number; payment_mode: string; payment_subject: string }[] {
  const totalKopecks = Math.round(totalRub * 100);
  const subtotalKopecks = items.reduce((s, it) => s + Math.round(it.lineTotalRub * 100), 0);

  if (items.length === 0 || subtotalKopecks <= 0) {
    return [
      {
        description: "Оплата заказа",
        quantity: "1.00",
        amount: { value: (totalKopecks / 100).toFixed(2), currency: "RUB" },
        vat_code: 1,
        payment_mode: "full_payment",
        payment_subject: "commodity",
      },
    ];
  }

  // Если есть скидка и у позиций qty > 1, проще передать каждую позицию как 1 строку («Товар ×N»)
  // — так исключаются ошибки округления деления на qty в чеке 54-ФЗ.
  const hasDiscount = totalKopecks !== subtotalKopecks;
  if (!hasDiscount) {
    return items.map((it) => ({
      description: it.name.slice(0, 128),
      quantity: `${it.qty}.00`,
      amount: { value: it.unitPriceRub.toFixed(2), currency: "RUB" },
      vat_code: 1,
      payment_mode: "full_payment",
      payment_subject: "commodity",
    }));
  }

  let remaining = totalKopecks;
  return items.map((it, idx) => {
    const isLast = idx === items.length - 1;
    const lineRaw = Math.round(it.lineTotalRub * 100);
    const allocated = isLast ? Math.max(1, remaining) : Math.max(1, Math.round((lineRaw / subtotalKopecks) * totalKopecks));
    remaining -= allocated;
    const label = it.qty > 1 ? `${it.name} ×${it.qty}` : it.name;
    return {
      description: label.slice(0, 128),
      quantity: "1.00",
      amount: { value: (allocated / 100).toFixed(2), currency: "RUB" },
      vat_code: 1,
      payment_mode: "full_payment",
      payment_subject: "commodity",
    };
  });
}
