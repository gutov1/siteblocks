import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { strFromU8, unzipSync } from "fflate";
import { createBlock } from "@siteblocks/blocks";
import { TEMPLATES } from "../prisma/templates.js";
import { createTestApp, sessionCookie } from "./helpers.js";

let app: FastifyInstance;
let prisma: PrismaClient;

beforeEach(async () => {
  if (app) await app.close();
  ({ app, prisma } = await createTestApp());
});
afterAll(async () => app.close());

async function userWithSite(email = "pro@example.com") {
  const reg = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: "secret123", consent: true },
  });
  const cookie = sessionCookie(reg);
  const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Экспорт" } })).json().site;
  return { cookie, site, userId: reg.json().user.id as string };
}

export async function makePlan(prisma: PrismaClient, userId: string, code: "business" | "pro") {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { code } });
  await prisma.subscription.updateMany({ where: { userId }, data: { status: "canceled" } });
  await prisma.subscription.create({ data: { userId, planId: plan.id } });
}

describe("экспорт (UC-9)", () => {
  it("недоступен без тарифа «Про» (BR-3)", async () => {
    const { cookie, site } = await userWithSite();
    const res = await app.inject({ method: "POST", url: `/api/sites/${site.id}/export`, headers: { cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("PLAN_REQUIRED");
  });

  it("формирует ZIP с валидным HTML, стилями и отчетом проверки (FR9-1, FR9-2, FR9-3)", async () => {
    const { cookie, site, userId } = await userWithSite();
    await makePlan(prisma, userId, "pro");
    const types = [
      "header", "header_centered", "hero", "hero_split", "banner_promo",
      "features", "about_split", "stats", "partners", "prices", "faq",
      "testimonials", "gallery", "portfolio_cards", "video_embed", "team",
      "steps", "cta", "catalog", "product_card", "product_list",
      "pricing_plans", "cart_banner", "form", "form_inline",
      "contacts", "contacts_map", "image", "text", "footer", "footer_columns",
    ];
    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${site.pages[0].id}/content`,
      headers: { cookie },
      payload: { content: types.map(createBlock) },
    });

    const res = await app.inject({ method: "POST", url: `/api/sites/${site.id}/export`, headers: { cookie } });
    expect(res.statusCode).toBe(201);
    const job = res.json().job;
    expect(job.status).toBe("ready");

    const download = await app.inject({ method: "GET", url: job.archiveUrl, headers: { cookie } });
    expect(download.headers["content-type"]).toBe("application/zip");
    const files = unzipSync(new Uint8Array(download.rawPayload));
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining(["index.html", "styles.css", "sitemap.xml", "README.txt", "validation-report.json"]),
    );

    const report = JSON.parse(strFromU8(files["validation-report.json"]!));
    if (report.errors) console.log(JSON.stringify(report.pages[0].messages.slice(0, 15), null, 1));
    expect(report.errors).toBe(0);

    const html = strFromU8(files["index.html"]!);
    expect(html).toContain('href="styles.css"');
    expect(html).not.toContain("data-sb-field");
    // FR9-3: кроме обработчика форм — никаких ссылок на сервер платформы
    const platformRefs = html.match(/https?:\/\/localhost:3000[^"]*/g) ?? [];
    expect(platformRefs.every((u) => u.includes("/api/public/forms/"))).toBe(true);
  });

  it("чужой пользователь не может скачать архив", async () => {
    const { cookie, site, userId } = await userWithSite();
    await makePlan(prisma, userId, "pro");
    const job = (await app.inject({ method: "POST", url: `/api/sites/${site.id}/export`, headers: { cookie } })).json().job;
    const { cookie: other } = await userWithSite("other@example.com");
    expect((await app.inject({ method: "GET", url: job.archiveUrl, headers: { cookie: other } })).statusCode).toBe(404);
  });

  it("шаблон «Ресторан кавказской кухни (Нальчик)» отдаёт встроенные фото, публикуется и экспортируется в ZIP", async () => {
    const imgRes = await app.inject({ method: "GET", url: "/uploads/templates/kbr/dastarkhan.jpg" });
    expect(imgRes.statusCode).toBe(200);
    expect(imgRes.headers["content-type"]).toContain("image/jpeg");

    const kbrDef = TEMPLATES.find((t) => t.name === "Ресторан кавказской кухни (Нальчик)");
    expect(kbrDef).toBeDefined();
    const tmpl = await prisma.template.create({
      data: { name: kbrDef!.name, category: kbrDef!.category, isPremium: kbrDef!.isPremium, content: kbrDef!.content as never },
    });

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "kbr@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);
    await makePlan(prisma, reg.json().user.id, "pro");

    const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Атажукин Нальчик", templateId: tmpl.id } })).json().site;
    expect(site.pages).toHaveLength(2);

    const pub = await app.inject({ method: "POST", url: `/api/sites/${site.id}/publish`, headers: { cookie }, payload: {} });
    expect(pub.statusCode).toBe(200);
    expect(pub.json().checks).toEqual([]);

    const exp = await app.inject({ method: "POST", url: `/api/sites/${site.id}/export`, headers: { cookie } });
    expect(exp.statusCode).toBe(201);
    const dl = await app.inject({ method: "GET", url: exp.json().job.archiveUrl, headers: { cookie } });
    const files = unzipSync(new Uint8Array(dl.rawPayload));
    const report = JSON.parse(strFromU8(files["validation-report.json"]!));
    expect(report.errors).toBe(0);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["index.html", "dostavka/index.html", "images/dastarkhan.jpg", "images/khychin-cheese.jpg", "images/interior.jpg"]));
  });
});
