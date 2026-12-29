import { describe, expect, it } from "vitest";
import {
  BLOCKS,
  CATEGORIES,
  DEFAULT_THEME,
  PageContentSchema,
  contrastRatio,
  createBlock,
  esc,
  renderBlock,
  renderPage,
  safeUrl,
  setByPath,
  siteCss,
} from "../src/index.js";

const publish = { mode: "publish" as const, siteName: "Тест", siteId: "s1", formEndpoint: "https://api.example/forms" };
const editor = { mode: "editor" as const, siteName: "Тест" };

describe("безопасность генерируемого кода (SEC-4)", () => {
  it("экранирует пользовательский текст", () => {
    expect(esc('<script>alert("x")</script>')).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    const block = { ...createBlock("text"), props: { title: "<img src=x onerror=alert(1)>", text: "a" } };
    const html = renderBlock(block, publish);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
  });

  it("не пропускает javascript: в ссылках", () => {
    expect(safeUrl("javascript:alert(1)")).toBe("#");
    expect(safeUrl("https://ya.ru")).toBe("https://ya.ru");
    expect(safeUrl("#contacts")).toBe("#contacts");
    expect(safeUrl("//evil.example")).toBe("#");
  });
});

describe("рендеринг блоков", () => {
  it("каждый тип блока рендерится со значениями по умолчанию", () => {
    for (const def of BLOCKS) {
      const html = renderBlock(createBlock(def.type), publish);
      expect(html.length, def.type).toBeGreaterThan(20);
    }
  });

  it("атрибуты редактирования есть только в режиме редактора (FR3-3)", () => {
    const b = createBlock("hero");
    expect(renderBlock(b, editor)).toContain('data-sb-field="title"');
    expect(renderBlock(b, publish)).not.toContain("data-sb-field");
  });

  it("скрытый на смартфоне блок получает служебный класс (FR5-2)", () => {
    const b = { ...createBlock("text"), hidden: { mobile: true } };
    expect(renderBlock(b, publish)).toContain('class="sb-hide-mobile"');
  });

  it("форма содержит согласие на обработку ПДн и ловушку для ботов (FR10-2, FR13-2)", () => {
    for (const type of ["form", "form_inline"]) {
      const html = renderBlock(createBlock(type), publish);
      expect(html).toContain('name="_consent"');
      expect(html).toContain('name="website"');
      expect(html).toContain('action="https://api.example/forms/s1"');
    }
  });

  it("витрина товаров и товарные блоки рендерят кнопки добавления в корзину", () => {
    for (const type of ["catalog", "product_card", "product_list", "pricing_plans"]) {
      const html = renderBlock(createBlock(type), publish);
      expect(html, type).toContain("sb-add-cart-btn");
    }
    expect(renderBlock(createBlock("cart_banner"), publish)).toContain("sb-cart-toggle");
  });

  it("в каждой категории библиотеки блоков есть минимум 2 модуля", () => {
    for (const cat of CATEGORIES) {
      const count = BLOCKS.filter((b) => b.category === cat.id).length;
      expect(count, cat.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("страница целиком", () => {
  it("без товарных блоков не добавляет значок корзины и HTML-панель заказа", () => {
    const html = renderPage({
      siteName: "Обычный сайт",
      siteId: "s1",
      pageTitle: "Главная",
      blocks: [createBlock("header"), createBlock("hero"), createBlock("footer")],
      cssHref: "styles.css",
      formEndpoint: "https://api.example/forms",
    });
    expect(html).not.toContain("sb-header-cart");
    expect(html).not.toContain("sb-cart-drawer-overlay");
    expect(html).not.toContain("<script>");
  });

  it("с товарным блоком автоматически включает иконку корзины и скрытые оверлеи заказа", () => {
    const html = renderPage({
      siteName: "Магазин",
      siteId: "s1",
      pageTitle: "Главная",
      blocks: [createBlock("header"), createBlock("product_card"), createBlock("footer")],
      cssHref: "styles.css",
      formEndpoint: "https://api.example/forms",
    });
    expect(html).toContain("sb-header-cart");
    expect(html).toContain('id="sb-cart-drawer-overlay" aria-hidden="true" style="display:none"');
    expect(html).toContain('id="sb-product-modal-overlay" aria-hidden="true" style="display:none"');
    expect(html).toContain('id="sb-cart-toast" role="status" aria-live="polite" style="display:none"');
  });

  it("формирует HTML5-документ с title и description", () => {
    const html = renderPage({
      siteName: "Салон «Лотос»",
      siteId: "s1",
      pageTitle: "Главная",
      seo: { title: "Салон красоты в Нальчике", description: "Стрижки и маникюр" },
      blocks: [createBlock("hero")],
      cssHref: "styles.css",
      formEndpoint: "https://api.example/forms",
    });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>Салон красоты в Нальчике</title>");
    expect(html).toContain('<meta name="description" content="Стрижки и маникюр">');
    expect(html).not.toContain("<script>"); // без формы скрипт не подключается
  });

  it("CSS включает только использованные блоки", () => {
    const css = siteCss(DEFAULT_THEME, [createBlock("faq")]);
    expect(css).toContain(".sb-faq");
    expect(css).not.toContain(".sb-gallery");
  });
});

describe("служебные функции", () => {
  it("setByPath не изменяет исходный объект (нужно для истории отмены)", () => {
    const src = { items: [{ title: "a" }, { title: "b" }] };
    const next = setByPath(src, "items.1.title", "c");
    expect(next.items[1]!.title).toBe("c");
    expect(src.items[1]!.title).toBe("b");
    expect(next.items[0]).toBe(src.items[0]);
  });

  it("проверяет контраст по WCAG (FR4-3)", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    expect(contrastRatio("#777777", "#ffffff")).toBeLessThan(4.5);
  });

  it("схема отклоняет неизвестный тип блока и повторяющиеся id", () => {
    expect(PageContentSchema.safeParse([{ id: "1", type: "virus", props: {} }]).success).toBe(false);
    const b = createBlock("text");
    expect(PageContentSchema.safeParse([b, b]).success).toBe(false);
    expect(PageContentSchema.safeParse([b]).success).toBe(true);
  });
});
