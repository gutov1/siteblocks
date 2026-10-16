import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { createBlock } from "@siteblocks/blocks";
import { createTestApp, sessionCookie } from "./helpers.js";

let app: FastifyInstance;
let prisma: PrismaClient;

beforeEach(async () => {
  if (app) await app.close();
  ({ app, prisma } = await createTestApp());
});
afterAll(async () => app.close());

async function userCookie(email = "owner@example.com") {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: "secret123", consent: true },
  });
  return sessionCookie(res);
}

function api(cookie: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) {
  return app.inject({ method, url, headers: { cookie }, payload });
}

describe("сайты", () => {
  it("создает пустой сайт с главной страницей и уникальным поддоменом (UC-2, FR2-3)", async () => {
    const cookie = await userCookie();
    const res = await api(cookie, "POST", "/api/sites", { name: "Салон Лотос" });
    expect(res.statusCode).toBe(201);
    const site = res.json().site;
    expect(site.subdomain).toBe("salon-lotos");
    expect(site.pages).toHaveLength(1);
    expect(site.pages[0].slug).toBe("index");
    expect(site.pages[0].content.length).toBeGreaterThan(0);
  });

  it("ограничивает число сайтов тарифом «Старт» (BR-1, FR2-4)", async () => {
    const cookie = await userCookie();
    expect((await api(cookie, "POST", "/api/sites", { name: "Первый" })).statusCode).toBe(201);
    const second = await api(cookie, "POST", "/api/sites", { name: "Второй" });
    expect(second.statusCode).toBe(403);
    expect(second.json().code).toBe("SITE_LIMIT");
  });

  it("не дает доступ к чужому сайту (SEC-3)", async () => {
    const owner = await userCookie();
    const site = (await api(owner, "POST", "/api/sites", { name: "Мой" })).json().site;
    const stranger = await userCookie("stranger@example.com");
    expect((await api(stranger, "GET", `/api/sites/${site.id}`)).statusCode).toBe(404);
    expect((await api(stranger, "DELETE", `/api/sites/${site.id}`)).statusCode).toBe(404);
  });

  it("сохраняет содержимое страницы и проверяет его по схеме (FR3-4)", async () => {
    const cookie = await userCookie();
    const site = (await api(cookie, "POST", "/api/sites", { name: "Мой" })).json().site;
    const url = `/api/sites/${site.id}/pages/${site.pages[0].id}/content`;

    const blocks = [createBlock("hero"), createBlock("faq")];
    expect((await api(cookie, "PUT", url, { content: blocks })).statusCode).toBe(200);
    const saved = (await api(cookie, "GET", `/api/sites/${site.id}`)).json().site.pages[0].content;
    expect(saved.map((b: { type: string }) => b.type)).toEqual(["hero", "faq"]);

    const bad = await api(cookie, "PUT", url, { content: [{ id: "x", type: "evil", props: {} }] });
    expect(bad.statusCode).toBe(400);
  });

  it("удаленный сайт уходит в корзину и пропадает из списка (USE-5)", async () => {
    const cookie = await userCookie();
    const site = (await api(cookie, "POST", "/api/sites", { name: "Мой" })).json().site;
    await api(cookie, "DELETE", `/api/sites/${site.id}`);
    expect((await api(cookie, "GET", "/api/sites")).json().sites).toHaveLength(0);
    const row = await prisma.site.findUniqueOrThrow({ where: { id: site.id } });
    expect(row.status).toBe("deleted");
    expect(row.deletedAt).not.toBeNull();
  });
});

describe("страницы", () => {
  it("добавляет страницу, проверяет уникальность адреса и не удаляет главную (FR14-2)", async () => {
    const cookie = await userCookie();
    const site = (await api(cookie, "POST", "/api/sites", { name: "Мой" })).json().site;
    const add = await api(cookie, "POST", `/api/sites/${site.id}/pages`, { title: "Услуги" });
    expect(add.statusCode).toBe(201);
    const dup = await api(cookie, "POST", `/api/sites/${site.id}/pages`, { title: "Другие", slug: "uslugi" });
    expect(dup.statusCode).toBe(409);
    const home = await api(cookie, "DELETE", `/api/sites/${site.id}/pages/${site.pages[0].id}`);
    expect(home.statusCode).toBe(400);
  });

  it("сохраняет SEO-параметры и проверяет их длину (UC-14, FR14-1)", async () => {
    const cookie = await userCookie();
    const site = (await api(cookie, "POST", "/api/sites", { name: "Мой" })).json().site;
    const url = `/api/sites/${site.id}/pages/${site.pages[0].id}`;
    expect((await api(cookie, "PATCH", url, { seo: { title: "Салон", description: "Описание" } })).statusCode).toBe(200);
    expect((await api(cookie, "PATCH", url, { seo: { title: "x".repeat(71) } })).statusCode).toBe(400);
  });
});

describe("шаблоны (UC-2)", () => {
  it("создает многостраничный сайт из шаблона и не дает бесплатному тарифу премиум-шаблон", async () => {
    const { TEMPLATES } = await import("../prisma/templates.js");
    for (const t of TEMPLATES) {
      await prisma.template.create({ data: { name: t.name, category: t.category, isPremium: t.isPremium, content: t.content as object } });
    }
    const cookie = await userCookie();
    const list = (await api(cookie, "GET", "/api/templates")).json().templates;
    expect(list.length).toBe(TEMPLATES.length);

    const salon = list.find((t: { name: string }) => t.name === "Салон красоты");
    const site = (await api(cookie, "POST", "/api/sites", { name: "Мой салон", templateId: salon.id })).json().site;
    expect(site.pages.map((p: { slug: string }) => p.slug)).toEqual(["index", "uslugi"]);
    expect(site.settings.theme.primary).toBe("#c2255c");

    const premium = list.find((t: { isPremium: boolean }) => t.isPremium);
    await api(cookie, "DELETE", `/api/sites/${site.id}`);
    const denied = await api(cookie, "POST", "/api/sites", { name: "Портфолио", templateId: premium.id });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe("PREMIUM_TEMPLATE");
  });
});
