import { contacts, features, footer, header, hero, imageBlock, textBlock } from "./blocks/basic.js";
import { cta, faq, form, gallery, prices, steps, team, testimonials } from "./blocks/extra.js";
import type { Block, BlockCategory, BlockDefinition } from "./types.js";

/** Все типы блоков платформы. Чтобы добавить новый блок, достаточно описать его и добавить сюда (MNT-2). */
export const BLOCKS: readonly BlockDefinition[] = [
  header,
  hero,
  cta,
  textBlock,
  features,
  steps,
  prices,
  testimonials,
  faq,
  team,
  imageBlock,
  gallery,
  form,
  contacts,
  footer,
];

const BY_TYPE = new Map(BLOCKS.map((b) => [b.type, b]));

export const CATEGORIES: { id: BlockCategory; title: string }[] = [
  { id: "header", title: "Шапка" },
  { id: "cover", title: "Обложки" },
  { id: "content", title: "Контент" },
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
  return globalThis.crypto.randomUUID();
}

/** Новый блок со значениями по умолчанию (используется при перетаскивании из панели блоков). */
export function createBlock(type: string): Block {
  const def = BY_TYPE.get(type);
  if (!def) throw new Error(`Неизвестный тип блока: ${type}`);
  return { id: newId(), type, props: structuredClone(def.defaults) };
}

/** Копия блока с новым id (FR3-2: копирование блока). */
export function duplicateBlock(block: Block): Block {
  return { ...structuredClone(block), id: newId() };
}

/** Свойства блока с подставленными значениями по умолчанию для отсутствующих полей. */
export function resolveProps(block: Block): Record<string, unknown> {
  const def = BY_TYPE.get(block.type);
  return { ...(def?.defaults ?? {}), ...block.props };
}
