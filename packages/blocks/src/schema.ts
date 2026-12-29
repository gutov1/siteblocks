import { z } from "zod";
import { isKnownType } from "./registry.js";

/** Ограничения размера, чтобы одна страница не могла «раздуть» базу данных. */
export const MAX_BLOCKS_PER_PAGE = 200;
export const MAX_PAGE_JSON_BYTES = 512 * 1024;

export const BlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.string().refine(isKnownType, { message: "Неизвестный тип блока" }),
  props: z.record(z.string(), z.unknown()),
  code: z.string().max(32).optional(),
  styles: z
    .object({
      customBg: z.string().max(64).optional(),
      customTextColor: z.string().max(64).optional(),
      paddingTop: z.number().int().min(0).max(300).optional(),
      paddingBottom: z.number().int().min(0).max(300).optional(),
      containerWidth: z.enum(["100%", "boxed"]).optional(),
    })
    .optional(),
  hidden: z.object({ desktop: z.boolean().optional(), mobile: z.boolean().optional() }).optional(),
});

/** Проверка содержимого страницы перед сохранением (ТЗ п. 2.5.4: структура JSON проверяется по схеме). */
export const PageContentSchema = z
  .array(BlockSchema)
  .max(MAX_BLOCKS_PER_PAGE, `На странице может быть не более ${MAX_BLOCKS_PER_PAGE} блоков`)
  .refine((blocks) => new Set(blocks.map((b) => b.id)).size === blocks.length, {
    message: "Идентификаторы блоков должны быть уникальны",
  })
  .refine((blocks) => JSON.stringify(blocks).length <= MAX_PAGE_JSON_BYTES, {
    message: "Слишком большой объем содержимого страницы",
  });

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Цвет в формате #RRGGBB");

export const ThemeSchema = z.object({
  primary: Hex,
  text: Hex,
  background: Hex,
  surface: Hex,
  font: z.enum(["system", "humanist", "geometric", "serif"]),
  radius: z.number().int().min(0).max(32),
  spacing: z.enum(["compact", "normal", "airy"]),
});

export const SeoSchema = z.object({
  title: z.string().max(70, "Title — не более 70 символов").optional(),
  description: z.string().max(160, "Description — не более 160 символов").optional(),
  ogImage: z.string().max(500).optional(),
});
