import { contacts, features, footer, header, hero, imageBlock, textBlock } from "./blocks/basic.js";
import { cartBanner, catalog, pricingPlans, productCard, productList } from "./blocks/catalog.js";
import { cta, faq, form, gallery, prices, steps, team, testimonials } from "./blocks/extra.js";
import {
  aboutSplit,
  bannerPromo,
  contactsMap,
  footerColumns,
  formInline,
  headerCentered,
  heroSplit,
  partners,
  portfolioCards,
  stats,
  videoEmbed,
} from "./blocks/library.js";
import type { Block, BlockCategory, BlockDefinition } from "./types.js";

/** Все типы блоков платформы. Чтобы добавить новый блок, достаточно описать его и добавить сюда (MNT-2). */
export const BLOCKS: readonly BlockDefinition[] = [
  header,
  headerCentered,
  hero,
  heroSplit,
  cta,
  bannerPromo,
  textBlock,
  aboutSplit,
  features,
  stats,
  steps,
  prices,
  testimonials,
  faq,
  team,
  partners,
  catalog,
  productCard,
  productList,
  pricingPlans,
  cartBanner,
  imageBlock,
  gallery,
  portfolioCards,
  videoEmbed,
  form,
  formInline,
  contacts,
  contactsMap,
  footer,
  footerColumns,
];

const BY_TYPE = new Map(BLOCKS.map((b) => [b.type, b]));

export const CATEGORIES: { id: BlockCategory; title: string }[] = [
  { id: "header", title: "Шапка" },
  { id: "cover", title: "Обложки" },
  { id: "content", title: "Контент" },
  { id: "commerce", title: "Товары и оплата" },
  { id: "media", title: "Медиа" },
  { id: "forms", title: "Формы" },
  { id: "contacts", title: "Контакты" },
  { id: "footer", title: "Подвал" },
];

export function getBlockDef(type: string): BlockDefinition | undefined {
  return BY_TYPE.get(type);
}

export function isKnownType(type: string): boolean {
  return BY_TYPE.has(type);
}

function newId(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return "b-" + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
}

function clone<T>(obj: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj)) as T;
}

/** Новый блок со значениями по умолчанию (используется при перетаскивании из панели блоков). */
export function createBlock(type: string): Block {
  const def = BY_TYPE.get(type);
  if (!def) throw new Error(`Неизвестный тип блока: ${type}`);
  return { id: newId(), type, code: def.code, props: clone(def.defaults) };
}

/** Копия блока с новым id (FR3-2: копирование блока). */
export function duplicateBlock(block: Block): Block {
  return { ...clone(block), id: newId() };
}

/** Свойства блока с подставленными значениями по умолчанию для отсутствующих полей. */
export function resolveProps(block: Block): Record<string, unknown> {
  const def = BY_TYPE.get(block.type);
  return { ...(def?.defaults ?? {}), ...block.props };
}
