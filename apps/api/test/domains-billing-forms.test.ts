import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { createBlock } from "@siteblocks/blocks";
import { normalizeHostname } from "../src/modules/domains/service.js";
import { createTestApp, fakeDns, sessionCookie } from "./helpers.js";
import { makePlan } from "./export.test.js";

let app: FastifyInstance;
let prisma: PrismaClient;
let sent: { channel: string; to: string; subject?: string; text: string }[];

beforeEach(async () => {
  if (app) await app.close();
  ({ app, prisma, sent } = await createTestApp());
});
afterAll(async () => app.close());

async function userWithSite(email = "owner@example.com") {
  const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email, password: "secret123", consent: true } });
  const cookie = sessionCookie(reg);
  const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Салон" } })).json().site;
  return { cookie, site, userId: reg.json().user.id as string };
}

const req = (cookie: string, method: "GET" | "POST" | "DELETE" | "PATCH" | "PUT", url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie }, payload });

describe("домены (UC-7)", () => {
  it("нормализует доменные имена, в том числе кириллические", () => {
    expect(normalizeHostname("https://My-Salon.RU/")).toBe("my-salon.ru");
    expect(normalizeHostname("салон.рф")).toMatch(/^xn--[a-z0-9]+\.xn--p1ai$/); // кириллица → punycode
    expect(normalizeHostname("localhost")).toBeNull();
    expect(normalizeHostname("bad_domain.ru")).toBeNull();
  });

  it("недоступен на тарифе «Старт» (BR-2)", async () => {
    const { cookie, site } = await userWithSite();
    const res = await req(cookie, "POST", `/api/sites/${site.id}/domains`, { hostname: "my-salon.ru" });
    expect(res.statusCode).toBe(403);
  });

  it("подтверждается по TXT-записи, выпускает SSL и начинает отдавать сайт (FR7-1–FR7-3)", async () => {
    const { cookie, site, userId } = await userWithSite();
    await makePlan(prisma, userId, "business");
    const added = await req(cookie, "POST", `/api/sites/${site.id}/domains`, { hostname: "my-salon.ru" });
    expect(added.statusCode).toBe(201);
    const domain = added.json().domain;
    expect(domain.instructions.txt.name).toBe("_siteblocks.my-salon.ru");

    // записи еще нет — проверка не проходит
    let check = (await req(cookie, "POST", `/api/domains/${domain.id}/check`)).json();
    expect(check.verified).toBe(false);
    expect(check.domain.dnsStatus).toBe("pending");

    // пользователь добавил запись у регистратора
    fakeDns.set(domain.instructions.txt.name, [domain.instructions.txt.value]);
    check = (await req(cookie, "POST", `/api/domains/${domain.id}/check`)).json();
    expect(check.verified).toBe(true);
    expect(check.domain.dnsStatus).toBe("verified");
    expect(check.domain.sslStatus).toBe("active");

    await req(cookie, "POST", `/api/sites/${site.id}/publish`, { force: true });
    const page = await app.inject({ method: "GET", url: "/", headers: { host: "my-salon.ru" } });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('<link rel="canonical" href="https://my-salon.ru/">');
  });

  it("один домен нельзя подключить к двум сайтам", async () => {
    const a = await userWithSite("a@example.com");
    const b = await userWithSite("b@example.com");
    await makePlan(prisma, a.userId, "business");
    await makePlan(prisma, b.userId, "business");
    await req(a.cookie, "POST", `/api/sites/${a.site.id}/domains`, { hostname: "shared.ru" });
    const second = await req(b.cookie, "POST", `/api/sites/${b.site.id}/domains`, { hostname: "shared.ru" });
    expect(second.statusCode).toBe(409);
  });
});

describe("тарифы и оплата (UC-8)", () => {
  it("годовая подписка дешевле на 20 % (BR-4)", async () => {
    const { cookie } = await userWithSite();
    const plans = (await req(cookie, "GET", "/api/billing/plans")).json().plans;
    const business = plans.find((p: { code: string }) => p.code === "business");
    expect(business.priceMonth).toBe(590);
    expect(business.priceYear).toBe(Math.round(590 * 12 * 0.8));
  });

  it("активирует тариф только после подтверждения оплаты и отправляет чек (FR8-2, FR8-3)", async () => {
    const { cookie } = await userWithSite();
    const checkout = (await req(cookie, "POST", "/api/billing/checkout", { plan: "pro", months: 1 })).json();
    expect(checkout.amount).toBe(1290);
    expect((await req(cookie, "GET", "/api/auth/me")).json().user.plan.code).toBe("start");

    const declined = await req(cookie, "POST", `/api/billing/payments/${checkout.paymentId}/confirm`, { success: false });
    expect(declined.json().status).toBe("declined");
    expect((await req(cookie, "GET", "/api/auth/me")).json().user.plan.code).toBe("start");

    const second = (await req(cookie, "POST", "/api/billing/checkout", { plan: "pro", months: 12 })).json();
    expect((await req(cookie, "POST", `/api/billing/payments/${second.paymentId}/confirm`, {})).json().status).toBe("paid");
    expect((await req(cookie, "GET", "/api/auth/me")).json().user.plan.code).toBe("pro");
    expect(sent.some((m) => m.subject?.includes("Оплата"))).toBe(true);
  });

  it("по окончании подписки переводит на «Старт», а через 7 дней отключает домен (BR-5)", async () => {
    const { cookie, site, userId } = await userWithSite();
    await makePlan(prisma, userId, "business");
    const domain = (await req(cookie, "POST", `/api/sites/${site.id}/domains`, { hostname: "late.ru" })).json().domain;
    fakeDns.set(domain.instructions.txt.name, [domain.instructions.txt.value]);
    await req(cookie, "POST", `/api/domains/${domain.id}/check`);

    await prisma.subscription.updateMany({ where: { userId, status: "active" }, data: { expiresAt: new Date(Date.now() - 86_400_000) } });
    await app.services.billing.processSubscriptions();
    expect((await req(cookie, "GET", "/api/auth/me")).json().user.plan.code).toBe("start");
    expect((await prisma.domain.findFirstOrThrow({ where: { id: domain.id } })).dnsStatus).toBe("verified"); // еще льготный период

    await app.services.billing.processSubscriptions(new Date(Date.now() + 8 * 86_400_000));
    expect((await prisma.domain.findFirstOrThrow({ where: { id: domain.id } })).dnsStatus).toBe("failed");
  });
});

describe("формы и заявки (UC-10, UC-11, UC-13)", () => {
  async function siteWithForm() {
    const ctx = await userWithSite();
    const form = createBlock("form");
    await req(ctx.cookie, "PUT", `/api/sites/${ctx.site.id}/pages/${ctx.site.pages[0].id}/content`, { content: [createBlock("hero"), form] });
    return { ...ctx, blockId: form.id };
  }
  const post = (siteId: string, payload: object, ip = "10.0.0.1") =>
    app.inject({ method: "POST", url: `/api/public/forms/${siteId}`, payload, remoteAddress: ip });

  it("принимает заявку, уведомляет владельца, проверяет обязательные поля и согласие", async () => {
    const { cookie, site, blockId } = await siteWithForm();
    const ok = await post(site.id, { _block: blockId, _consent: "on", f0: "Анна", f1: "+79001234567", f2: "Хочу записаться" });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers["access-control-allow-origin"]).toBe("*");
    expect(sent.some((m) => m.channel === "email" && m.text.includes("Анна"))).toBe(true);

    expect((await post(site.id, { _block: blockId, _consent: "on", f0: "Анна" })).statusCode).toBe(400); // нет телефона
    expect((await post(site.id, { _block: blockId, f0: "Анна", f1: "1" })).statusCode).toBe(400); // нет согласия
    expect((await post(site.id, { _block: "чужой-блок", _consent: "on", f0: "a", f1: "b" })).statusCode).toBe(400);

    const list = (await req(cookie, "GET", `/api/sites/${site.id}/submissions`)).json().submissions;
    expect(list).toHaveLength(1);
    expect(list[0].data["Имя"]).toBe("Анна");
  });

  it("ловушка для ботов и ограничение частоты (FR13-2)", async () => {
    const { cookie, site, blockId } = await siteWithForm();
    const bot = await post(site.id, { _block: blockId, _consent: "on", f0: "bot", f1: "1", website: "http://spam" });
    expect(bot.statusCode).toBe(200); // боту отвечаем «успешно»…
    expect((await req(cookie, "GET", `/api/sites/${site.id}/submissions`)).json().submissions).toHaveLength(0); // …но не сохраняем

    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await post(site.id, { _block: blockId, _consent: "on", f0: `n${i}`, f1: "1" }, "10.0.0.9")).statusCode);
    expect(codes.filter((c) => c === 429).length).toBeGreaterThan(0);
  });

  it("выгружает заявки в CSV для Excel (FR11-2)", async () => {
    const { cookie, site, blockId } = await siteWithForm();
    await post(site.id, { _block: blockId, _consent: "on", f0: 'Иван "Ваня"', f1: "+7900" });
    const res = await req(cookie, "GET", `/api/sites/${site.id}/submissions.csv`);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.body.charCodeAt(0)).toBe(0xfeff);
    expect(res.body).toContain('"Иван ""Ваня"""');
  });

  it("обычная HTML-форма без JavaScript тоже работает", async () => {
    const { site, blockId } = await siteWithForm();
    const res = await app.inject({
      method: "POST",
      url: `/api/public/forms/${site.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({ _block: blockId, _consent: "on", f0: "Олег", f1: "+7" }).toString(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("Спасибо");
  });

  it("быстрая форма в одну строку (form_inline) также принимает заявки", async () => {
    const ctx = await userWithSite();
    const form = createBlock("form_inline");
    await req(ctx.cookie, "PUT", `/api/sites/${ctx.site.id}/pages/${ctx.site.pages[0].id}/content`, { content: [form] });
    const ok = await post(ctx.site.id, { _block: form.id, _consent: "on", f0: "Максим", f1: "+79009998877" });
    expect(ok.statusCode).toBe(200);
    const list = (await req(ctx.cookie, "GET", `/api/sites/${ctx.site.id}/submissions`)).json().submissions;
    expect(list).toHaveLength(1);
    expect(list[0].data["Ваше имя"]).toBe("Максим");
  });

  it("принимает заказ из корзины, создает страницу оплаты и подтверждает платеж", async () => {
    const { cookie, site } = await userWithSite();
    const orderRes = await app.inject({
      method: "POST",
      url: `/api/public/forms/order/${site.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        _block: "cart",
        product_name: "Заказ (1 поз.): Caffè Latte x2",
        product_price: "580 ₽",
        customer_name: "Елена",
        customer_phone: "+79005554433",
        customer_delivery: "Курьерская доставка",
        customer_address: "ул. Ленина, 10",
      }).toString(),
    });
    expect(orderRes.statusCode).toBe(303);
    const payUrl = orderRes.headers.location!;
    expect(payUrl).toMatch(/^\/api\/public\/pay\//);

    const payPage = await app.inject({ method: "GET", url: payUrl });
    expect(payPage.statusCode).toBe(200);
    expect(payPage.body).toContain("Caffè Latte x2");
    expect(payPage.body).toContain("580 ₽");

    const confirm = await app.inject({
      method: "POST",
      url: `${payUrl}/confirm`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({ method: "СБП (Система быстрых платежей)" }).toString(),
    });
    expect(confirm.statusCode).toBe(200);
    expect(confirm.body).toContain("Заказ успешно оплачен");
    expect(confirm.body).toContain("Вернуться в магазин");

    const list = (await req(cookie, "GET", `/api/sites/${site.id}/submissions`)).json().submissions;
    expect(list).toHaveLength(1);
    expect(list[0].data["Статус"]).toBe("Оплачено");
    expect(list[0].data["Способ оплаты"]).toBe("СБП (Система быстрых платежей)");
    expect(sent.some((m) => m.channel === "email" && m.text.includes("580 ₽"))).toBe(true);
  });
});
