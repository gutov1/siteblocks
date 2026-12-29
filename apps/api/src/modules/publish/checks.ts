import { PLACEHOLDER_IMAGE, getBlockDef, resolveProps, type Block, type FieldDef } from "@siteblocks/blocks";

export interface PublishCheck {
  level: "error" | "warning";
  page: string;
  message: string;
}

export interface CheckPage {
  title: string;
  slug: string;
  content: Block[];
  seo?: { title?: string; description?: string } | null;
}

/** Обходит все поля блока (включая элементы списков) и возвращает пары «поле → значение». */
function* walkFields(fields: FieldDef[], props: Record<string, unknown>): Generator<[FieldDef, unknown]> {
  for (const f of fields) {
    const v = props[f.key];
    if (f.kind === "list" && Array.isArray(v)) {
      for (const item of v) if (item && typeof item === "object") yield* walkFields(f.itemFields ?? [], item as Record<string, unknown>);
    } else {
      yield [f, v];
    }
  }
}

/**
 * FR6-1: проверка сайта перед публикацией.
 * Ошибки (error) блокируют публикацию; предупреждения (warning) можно пропустить кнопкой
 * «Опубликовать с предупреждениями».
 */
export function checkSite(pages: CheckPage[]): PublishCheck[] {
  const checks: PublishCheck[] = [];
  const slugs = new Set(pages.map((p) => p.slug));

  for (const page of pages) {
    const name = page.title;
    if (!page.content.length) {
      checks.push({ level: "error", page: name, message: "страница пустая — добавьте хотя бы один блок" });
      continue;
    }

    const anchors = new Set(
      page.content.map((b) => resolveProps(b)["anchor"]).filter((a): a is string => typeof a === "string" && a !== ""),
    );

    for (const block of page.content) {
      const def = getBlockDef(block.type);
      if (!def) continue;
      const props = resolveProps(block);

      if ((block.type === "form" || block.type === "form_inline") && !(Array.isArray(props["fields"]) && props["fields"].length)) {
        checks.push({ level: "error", page: name, message: `в блоке «${def.title}» нет ни одного поля` });
      }

      let missingImages = 0;
      for (const [field, value] of walkFields(def.fields, props)) {
        const v = typeof value === "string" ? value.trim() : "";
        if (field.kind === "image" && (!v || v === PLACEHOLDER_IMAGE)) missingImages++;
        if (field.kind !== "url" || !v) continue;
        if (v === "#") {
          checks.push({ level: "warning", page: name, message: `в блоке «${def.title}» есть ссылка-заглушка «#»` });
        } else if (v.startsWith("#")) {
          if (!anchors.has(v.slice(1))) {
            checks.push({ level: "warning", page: name, message: `ссылка «${v}» в блоке «${def.title}» ведет на несуществующий раздел` });
          }
        } else if (v.startsWith("/") && !v.startsWith("/uploads/")) {
          const slug = v.replace(/^\/+|\/+$/g, "").split(/[#?]/)[0] || "index";
          if (!slugs.has(slug)) {
            checks.push({ level: "warning", page: name, message: `ссылка «${v}» в блоке «${def.title}» ведет на несуществующую страницу` });
          }
        } else if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(v)) {
          checks.push({ level: "error", page: name, message: `некорректная ссылка «${v}» в блоке «${def.title}»` });
        }
      }
      if (missingImages) {
        checks.push({ level: "warning", page: name, message: `в блоке «${def.title}» не выбрано изображений: ${missingImages}` });
      }
    }

    if (!page.seo?.description) {
      checks.push({ level: "warning", page: name, message: "не заполнено SEO-описание (description) — будет пустым в поиске" });
    }
  }
  return checks;
}
