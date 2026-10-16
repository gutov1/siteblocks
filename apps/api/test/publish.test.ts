import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createBlock } from "@siteblocks/blocks";
import { createTestApp, sessionCookie } from "./helpers.js";

let app: FastifyInstance;

beforeEach(async () => {
  if (app) await app.close();
  ({ app } = await createTestApp());
});
afterAll(async () => app.close());

async function setup() {
  const reg = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email: "pub@example.com", password: "secret123", consent: true },
  });
  const cookie = sessionCookie(reg);
  const site = (
    await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Салон Лотос" } })
  ).json().site;
  return { cookie, site };
}

const call = (cookie: string, url: string, payload: object = {}) =>
  app.inject({ method: "POST", url, headers: { cookie }, payload });

describe("публикация (UC-6)", () => {
  it("сначала показывает предупреждения проверки, публикует только с подтверждением (FR6-1)", async () => {
    const { cookie, site } = await setup();
    const first = (await call(cookie, `/api/sites/${site.id}/publish`)).json();
    expect(first.published).toBe(false);
    expect(first.checks.some((c: { message: string }) => c.message.includes("SEO"))).toBe(true);

    const forced = (await call(cookie, `/api/sites/${site.id}/publish`, { force: true })).json();
    expect(forced.published).toBe(true);
    expect(forced.versionNumber).toBe(1);
  });

  it("пустая страница — ошибка, публикация невозможна даже с подтверждением", async () => {
    const { cookie, site } = await setup();
    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${site.pages[0].id}/content`,
      headers: { cookie },
      payload: { content: [] },
    });
    const res = (await call(cookie, `/api/sites/${site.id}/publish`, { force: true })).json();
    expect(res.published).toBe(false);
    expect(res.checks[0].level).toBe("error");
  });

  it("опубликованный сайт открывается по поддомену, а другие страницы — по своим адресам (FR6-4)", async () => {
    const { cookie, site } = await setup();
    const page = (await call(cookie, `/api/sites/${site.id}/pages`, { title: "Услуги" })).json().page;
    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${page.id}/content`,
      headers: { cookie },
      payload: { content: [createBlock("prices")] },
    });
    await call(cookie, `/api/sites/${site.id}/publish`, { force: true });
    app.invalidateSiteHosts();

    const home = await app.inject({ method: "GET", url: "/", headers: { host: "salon-lotos.localhost:3000" } });
    expect(home.statusCode).toBe(200);
    expect(home.headers["content-type"]).toContain("text/html");
    expect(home.body).toContain("<!doctype html>");
    expect(home.body).not.toContain("data-sb-field");

    const redirect = await app.inject({ method: "GET", url: "/uslugi", headers: { host: "salon-lotos.localhost:3000" } });
    expect(redirect.statusCode).toBe(301);
    const prices = await app.inject({ method: "GET", url: "/uslugi/", headers: { host: "salon-lotos.localhost:3000" } });
    expect(prices.body).toContain("sb-prices");

    const css = await app.inject({ method: "GET", url: "/styles.css", headers: { host: "salon-lotos.localhost:3000" } });
    expect(css.headers["content-type"]).toContain("text/css");
    const sitemap = await app.inject({ method: "GET", url: "/sitemap.xml", headers: { host: "salon-lotos.localhost:3000" } });
    expect(sitemap.body).toContain("http://salon-lotos.localhost:3000/uslugi/");

    const escape = await app.inject({ method: "GET", url: "/../../.env", headers: { host: "salon-lotos.localhost:3000" } });
    expect(escape.statusCode).toBe(404);
  });

  it("неопубликованный или чужой поддомен отдает 404", async () => {
    await setup();
    const res = await app.inject({ method: "GET", url: "/", headers: { host: "salon-lotos.localhost:3000" } });
    expect(res.statusCode).toBe(404);
  });

  it("восстановление версии доступно только на тарифе «Про» (UC-12)", async () => {
    const { cookie, site } = await setup();
    await call(cookie, `/api/sites/${site.id}/publish`, { force: true });
    const versions = (await app.inject({ method: "GET", url: `/api/sites/${site.id}/versions`, headers: { cookie } })).json().versions;
    expect(versions).toHaveLength(1);
    const res = await call(cookie, `/api/sites/${site.id}/versions/${versions[0].id}/restore`);
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("PLAN_REQUIRED");
  });
});

describe("загрузка изображений", () => {
  it("принимает PNG и отклоняет файл, который только называется картинкой", async () => {
    const { cookie } = await setup();
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489", "hex");
    const boundary = "----sbtest";
    const body = (content: Buffer, name: string) =>
      Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: image/png\r\n\r\n`),
        content,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
    const headers = { cookie, "content-type": `multipart/form-data; boundary=${boundary}` };

    const ok = await app.inject({ method: "POST", url: "/api/uploads", headers, payload: body(png, "a.png") });
    expect(ok.statusCode).toBe(201);
    const url: string = ok.json().url;
    expect(url).toMatch(/^\/uploads\/.+\.png$/);
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(200);

    const fake = await app.inject({ method: "POST", url: "/api/uploads", headers, payload: body(Buffer.from("<script>alert(1)</script>"), "x.png") });
    expect(fake.statusCode).toBe(415);
  });
});
