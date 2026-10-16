import { describe, expect, it } from "vitest";
import { createBlock } from "@siteblocks/blocks";
import { checkSite } from "../src/modules/publish/checks.js";

const page = (content: ReturnType<typeof createBlock>[], slug = "index") => ({
  title: "Главная",
  slug,
  content,
  seo: { description: "Описание" },
});

describe("проверка перед публикацией (FR6-1)", () => {
  it("ссылка на существующий раздел страницы — не ошибка", () => {
    const header = { ...createBlock("header"), props: { ...createBlock("header").props, links: [{ label: "Контакты", url: "#contacts" }], buttonUrl: "#contacts" } };
    const checks = checkSite([page([header, createBlock("contacts")])]);
    expect(checks.filter((c) => c.message.includes("#contacts"))).toEqual([]);
  });

  it("ссылка на несуществующий раздел или страницу — предупреждение", () => {
    const hero = { ...createBlock("hero"), props: { ...createBlock("hero").props, buttonUrl: "#nowhere" } };
    const cta = { ...createBlock("cta"), props: { ...createBlock("cta").props, buttonUrl: "/missing/" } };
    const checks = checkSite([page([hero, cta])]);
    expect(checks.some((c) => c.level === "warning" && c.message.includes("#nowhere"))).toBe(true);
    expect(checks.some((c) => c.level === "warning" && c.message.includes("/missing/"))).toBe(true);
  });

  it("опасная ссылка — ошибка", () => {
    const cta = { ...createBlock("cta"), props: { ...createBlock("cta").props, buttonUrl: "javascript:alert(1)" } };
    expect(checkSite([page([cta])]).some((c) => c.level === "error")).toBe(true);
  });
});
