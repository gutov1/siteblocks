import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createBlock } from "@siteblocks/blocks";
import { decryptSecret, encryptSecret, maskSecret } from "../src/lib/crypto.js";
import {
  verifyYooMoneyNotificationSignature,
  type YooKassaClient,
  type YooKassaPaymentResponse,
} from "../src/lib/payments.js";
import { buildReceiptItems, extractSiteCatalog, parseLegacyProductSummary, priceCartItems } from "../src/lib/pricing.js";
import { createTestApp, sessionCookie } from "./helpers.js";

let app: FastifyInstance | null = null;

afterEach(async () => {
  if (app) {
    await app.close();
    app = null;
  }
});

/** Детерминированный стенд ЮKassa API v3 для проверки создания, проверки статуса, чеков 54-ФЗ и возвратов. */
function makeFakeYooKassa() {
  let seq = 1;
  const payments = new Map<string, YooKassaPaymentResponse>();
  const createdPayloads: Record<string, unknown>[] = [];
  const refunds: { id: string; paymentId: string; amountRub: number }[] = [];

  const client: YooKassaClient = {
    async createPayment(_creds, input) {
      const id = `yk_test_${seq++}`;
      createdPayloads.push(input as unknown as Record<string, unknown>);
      const record: YooKassaPaymentResponse = {
        id,
        status: "pending",
        paid: false,
        test: true,
        amount: { value: input.amountRub.toFixed(2), currency: "RUB" },
        description: input.description,
        confirmation: { type: "redirect", confirmation_url: `https://yoomoney.ru/checkout/payments/v2/contract?orderId=${id}` },
        metadata: input.metadata,
      };
      payments.set(id, record);
      return record;
    },
    async getPayment(_creds, paymentId) {
      const p = payments.get(paymentId);
      if (!p) throw new Error(`Платеж ${paymentId} не найден`);
      return p;
    },
    async createRefund(_creds, input) {
      const id = `rf_test_${seq++}`;
      refunds.push({ id, paymentId: input.paymentId, amountRub: input.amountRub });
      return { id, payment_id: input.paymentId, status: "succeeded", amount: { value: input.amountRub.toFixed(2), currency: "RUB" } };
    },
    async getMe(creds) {
      return {
        account_id: creds.shopId,
        status: "enabled",
        test: creds.secretKey.startsWith("test_"),
        fiscalization_enabled: false,
        payment_methods: ["bank_card", "yoo_money"],
      };
    },
  };

  const setPaymentState = (
    id: string,
    status: YooKassaPaymentResponse["status"],
    pm: YooKassaPaymentResponse["payment_method"] = { type: "bank_card", card: { card_type: "MasterCard", last4: "4444" } },
  ) => {
    const p = payments.get(id)!;
    p.status = status;
    p.paid = status === "succeeded";
    p.payment_method = pm;
  };

  return { client, payments, createdPayloads, refunds, setPaymentState };
}

function signYooMoney(params: Record<string, string>, secret: string): string {
  const str = [
    params["notification_type"] ?? "",
    params["operation_id"] ?? "",
    params["amount"] ?? "",
    params["currency"] ?? "",
    params["datetime"] ?? "",
    params["sender"] ?? "",
    params["codepro"] ?? "",
    secret,
    params["label"] ?? "",
  ].join("&");
  return createHash("sha1").update(str, "utf8").digest("hex");
}

describe("шифрование секретов и серверный расчёт цен", () => {
  it("шифрует и расшифровывает ключи через AES-256-GCM и маскирует при выводе", () => {
    const master = "super-secret-jwt-key-123456";
    const enc = encryptSecret("test_secret_key_9876", master);
    expect(enc).toMatch(/^enc:v1:/);
    expect(enc).not.toContain("9876");
    expect(decryptSecret(enc, master)).toBe("test_secret_key_9876");
    expect(decryptSecret(enc, "wrong-master-key-0000")).toBeUndefined();
    expect(maskSecret("test_secret_key_9876")).toBe("••••••••9876");
  });

  it("пересчитывает цены из каталога, применяет промокод и точно балансирует чек 54-ФЗ", () => {
    const cat = createBlock("catalog");
    const catalog = extractSiteCatalog([{ content: [cat] }]);
    const priced = priceCartItems(
      [
        { name: "Caffè Latte", qty: 2 },
        { name: "Шоколадный круассан", qty: 1 },
      ],
      catalog,
      "START10",
    );
    // 290*2 + 240 = 820; -10% = 738
    expect(priced.subtotalRub).toBe(820);
    expect(priced.totalRub).toBe(738);
    expect(priced.promo?.code).toBe("START10");

    const receiptItems = buildReceiptItems(priced.items, priced.totalRub);
    const sumReceipt = receiptItems.reduce((s, x) => s + Number(x.amount.value) * Number(x.quantity), 0);
    expect(Math.round(sumReceipt * 100)).toBe(73800);
  });

  it("разбирает строку ранее опубликованной корзины без cart_items (включая запятые в названиях)", () => {
    const parsed = parseLegacyProductSummary(
      "Заказ (2 поз.): Эфиопия Иргачеффе, 250 г x2, Бриошь со скрэмблом, лососем и авокадо x1",
    );
    expect(parsed).toEqual([
      { name: "Эфиопия Иргачеффе, 250 г", qty: 2 },
      { name: "Бриошь со скрэмблом, лососем и авокадо", qty: 1 },
    ]);
  });

  it("проверяет SHA-1 подпись HTTP-уведомления ЮMoney в официальном порядке полей", () => {
    const body = {
      notification_type: "card-incoming",
      operation_id: "op_123",
      amount: "568.40",
      currency: "643",
      datetime: "2026-12-29T12:00:00Z",
      sender: "",
      codepro: "false",
      label: "order-uuid-1",
    };
    const secret = "ym_secret_word";
    const sha1_hash = signYooMoney(body, secret);
    expect(verifyYooMoneyNotificationSignature({ ...body, sha1_hash }, secret)).toBe(true);
    expect(verifyYooMoneyNotificationSignature({ ...body, sha1_hash }, "wrong")).toBe(false);
    expect(verifyYooMoneyNotificationSignature({ ...body, amount: "1.00", sha1_hash }, secret)).toBe(false);
  });
});

describe("ЮKassa API v3: настройки сайта, заказы, чек 54-ФЗ, вебхук и возврат", () => {
  it("шифрует ключи в БД, не раскрывает секрет в API и проверяет подключение (/v3/me)", async () => {
    const yk = makeFakeYooKassa();
    const ctx = await createTestApp({ yookassaClient: yk.client });
    app = ctx.app;

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "shop@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);
    const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Кофейня" } })).json().site;

    const upd = await app.inject({
      method: "PATCH",
      url: `/api/sites/${site.id}`,
      headers: { cookie },
      payload: {
        payments: {
          mode: "yookassa",
          yookassa: { shopId: "555123", secretKey: "test_my_secret_4321", sendReceipt: true },
        },
      },
    });
    expect(upd.statusCode).toBe(200);
    expect(upd.json().site.payments.yookassa.hasSecretKey).toBe(true);
    expect(upd.json().site.payments.yookassa.secretKeyMask).toBe("••••••••4321");
    expect(JSON.stringify(upd.json())).not.toContain("test_my_secret_4321");

    // Проверяем, что в БД лежит шифротекст, а не открытый ключ
    const dbSite = await ctx.prisma.site.findUniqueOrThrow({ where: { id: site.id } });
    expect(JSON.stringify(dbSite.settings)).toContain("enc:v1:");
    expect(JSON.stringify(dbSite.settings)).not.toContain("test_my_secret_4321");

    // Проверка подключения через /v3/me
    const tested = await app.inject({ method: "POST", url: `/api/sites/${site.id}/payments/test`, headers: { cookie }, payload: {} });
    expect(tested.statusCode).toBe(200);
    expect(tested.json()).toMatchObject({ ok: true, accountId: "555123", test: true, paymentMethods: ["Банковские карты", "ЮMoney"] });
  });

  it("пересчитывает подменённую цену на сервере, редиректит в ЮKassa, синхронизирует статус и делает возврат", async () => {
    const yk = makeFakeYooKassa();
    const ctx = await createTestApp({ yookassaClient: yk.client });
    app = ctx.app;

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "bistro@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);
    const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Бистро" } })).json().site;

    // Размещаем каталог (Caffè Latte = 290 ₽) и включаем ЮKassa с чеком 54-ФЗ
    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${site.pages[0].id}/content`,
      headers: { cookie },
      payload: { content: [createBlock("catalog")] },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/sites/${site.id}`,
      headers: { cookie },
      payload: { payments: { mode: "yookassa", yookassa: { shopId: "999111", secretKey: "test_key_9999", sendReceipt: true } } },
    });

    // Покупатель пытается подменить product_price на «1 ₽»
    const orderRes = await app.inject({
      method: "POST",
      url: `/api/public/forms/order/${site.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        _block: "cart",
        product_name: "Заказ (1 поз.): Caffè Latte x2",
        product_price: "1 ₽",
        cart_items: JSON.stringify([{ name: "Caffè Latte", qty: 2 }]),
        customer_promocode: "START10",
        customer_name: "Амир",
        customer_phone: "+7 (900) 111-22-33",
        customer_delivery: "Самовывоз",
      }).toString(),
    });
    expect(orderRes.statusCode).toBe(303);
    expect(orderRes.headers.location).toMatch(/^https:\/\/yoomoney\.ru\/checkout\/payments\/v2\/contract\?orderId=yk_test_1$/);

    // ЮKassa получила реальную сумму 522 ₽ (290*2 - 10%), а НЕ 1 ₽, плюс чек 54-ФЗ
    expect(yk.createdPayloads[0]?.["amountRub"]).toBe(522);
    const receipt = yk.createdPayloads[0]?.["receipt"] as { customer: { phone: string }; items: { amount: { value: string } }[] };
    expect(receipt.customer.phone).toBe("79001112233");
    expect(receipt.items[0]?.amount.value).toBe("522.00");

    // Публичный /confirm заблокирован для заказов ЮKassa
    const submissions0 = (await app.inject({ method: "GET", url: `/api/sites/${site.id}/submissions`, headers: { cookie } })).json().submissions;
    const orderId = submissions0[0].id as string;
    expect(submissions0[0].data["Сумма"]).toBe("522 ₽");
    expect(submissions0[0].data["Статус"]).toBe("Ожидает оплаты");
    expect(Object.keys(submissions0[0].data).some((k) => k.startsWith("_"))).toBe(false);

    const hackConfirm = await app.inject({ method: "POST", url: `/api/public/pay/${orderId}/confirm`, payload: {} });
    expect(hackConfirm.statusCode).toBe(403);

    // ЮKassa завершает оплату картой; покупатель возвращается на return_url (работает на localhost!)
    yk.setPaymentState("yk_test_1", "succeeded", { type: "bank_card", card: { card_type: "Mir", last4: "4444" } });
    const returnPage = await app.inject({ method: "GET", url: `/api/public/pay/${orderId}` });
    expect(returnPage.statusCode).toBe(200);
    expect(returnPage.body).toContain("Заказ успешно оплачен");
    expect(returnPage.body).toContain("Банковская карта (Mir •••• 4444)");

    // Повторный webhook идемпотентен и не шлёт дубль уведомления
    const emailsBefore = ctx.sent.length;
    const wh = await app.inject({
      method: "POST",
      url: "/api/webhooks/yookassa",
      payload: { event: "payment.succeeded", object: { id: "yk_test_1", metadata: { kind: "site_order", orderId } } },
    });
    expect(wh.statusCode).toBe(200);
    expect(ctx.sent.length).toBe(emailsBefore);

    // Возврат средств владельцем из кабинета
    const refundRes = await app.inject({
      method: "POST",
      url: `/api/sites/${site.id}/orders/${orderId}/refund`,
      headers: { cookie },
    });
    expect(refundRes.statusCode).toBe(200);
    expect(refundRes.json()).toMatchObject({ status: "Возврат" });
    expect(yk.refunds).toHaveLength(1);
    expect(yk.refunds[0]?.amountRub).toBe(522);

    const submissionsAfter = (await app.inject({ method: "GET", url: `/api/sites/${site.id}/submissions`, headers: { cookie } })).json().submissions;
    expect(submissionsAfter[0].data["Статус"]).toBe("Возврат");
    expect(submissionsAfter[0].data["ID возврата"]).toBe(yk.refunds[0]?.id);
  });

  it("поддерживает отмену платежа и повторную оплату в ЮKassa", async () => {
    const yk = makeFakeYooKassa();
    const ctx = await createTestApp({ yookassaClient: yk.client });
    app = ctx.app;

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "retry@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);
    const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Магазин" } })).json().site;
    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${site.pages[0].id}/content`,
      headers: { cookie },
      payload: { content: [createBlock("catalog")] },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/sites/${site.id}`,
      headers: { cookie },
      payload: { payments: { mode: "yookassa", yookassa: { shopId: "123", secretKey: "test_1234" } } },
    });

    await app.inject({
      method: "POST",
      url: `/api/public/forms/order/${site.id}`,
      payload: { cart_items: [{ name: "Caffè Latte", qty: 1 }], customer_name: "Олег", customer_phone: "+79001234567" },
    });
    const orderId = (await app.inject({ method: "GET", url: `/api/sites/${site.id}/submissions`, headers: { cookie } })).json().submissions[0].id as string;

    yk.setPaymentState("yk_test_1", "canceled");
    const canceledPage = await app.inject({ method: "GET", url: `/api/public/pay/${orderId}` });
    expect(canceledPage.body).toContain("Платёж отменён");
    expect(canceledPage.body).toContain("Оплатить повторно");

    const retry = await app.inject({ method: "POST", url: `/api/public/pay/${orderId}/retry` });
    expect(retry.statusCode).toBe(303);
    expect(retry.headers.location).toContain("orderId=yk_test_2");
  });
});

describe("ЮMoney Quickpay (личный кошелёк физлица): форма, SHA-1 вебхук и ручное подтверждение", () => {
  it("открывает форму Quickpay на yoomoney.ru, проверяет SHA-1 вебхук и поддерживает ручное подтверждение", async () => {
    const ctx = await createTestApp();
    app = ctx.app;

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "ym@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);
    const site = (await app.inject({ method: "POST", url: "/api/sites", headers: { cookie }, payload: { name: "Лавка" } })).json().site;

    await app.inject({
      method: "PUT",
      url: `/api/sites/${site.id}/pages/${site.pages[0].id}/content`,
      headers: { cookie },
      payload: { content: [createBlock("catalog")] },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/sites/${site.id}`,
      headers: { cookie },
      payload: { payments: { mode: "yoomoney", yoomoney: { wallet: "410011234567890", notificationSecret: "my_ym_secret_99" } } },
    });

    const orderRes = await app.inject({
      method: "POST",
      url: `/api/public/forms/order/${site.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        _block: "cart",
        cart_items: JSON.stringify([{ name: "Caffè Latte", qty: 1 }]),
        customer_name: "Иван",
        customer_phone: "+79005556677",
      }).toString(),
    });
    expect(orderRes.statusCode).toBe(303);
    const payUrl = orderRes.headers.location!;
    const orderId = payUrl.split("/").pop()!;

    // Страница оплаты содержит форму отправки на https://yoomoney.ru/quickpay/confirm
    const page = await app.inject({ method: "GET", url: payUrl });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("https://yoomoney.ru/quickpay/confirm");
    expect(page.body).toContain("410011234567890");
    expect(page.body).toContain("290.00");

    // Поддельный вебхук отклонён
    const badWh = await app.inject({
      method: "POST",
      url: "/api/webhooks/yoomoney",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        notification_type: "card-incoming",
        operation_id: "op_bad",
        amount: "284.20",
        withdraw_amount: "290.00",
        currency: "643",
        datetime: "2026-12-29T12:00:00Z",
        sender: "",
        codepro: "false",
        label: orderId,
        sha1_hash: "0000000000000000000000000000000000000000",
      }).toString(),
    });
    expect(badWh.statusCode).toBe(403);

    // Настоящий SHA-1 вебхук от ЮMoney подтверждает заказ
    const payloadObj = {
      notification_type: "card-incoming",
      operation_id: "op_real_777",
      amount: "284.20",
      withdraw_amount: "290.00",
      currency: "643",
      datetime: "2026-12-29T12:00:00Z",
      sender: "",
      codepro: "false",
      label: orderId,
    };
    const goodWh = await app.inject({
      method: "POST",
      url: "/api/webhooks/yoomoney",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({ ...payloadObj, sha1_hash: signYooMoney(payloadObj, "my_ym_secret_99") }).toString(),
    });
    expect(goodWh.statusCode).toBe(200);

    const subs = (await app.inject({ method: "GET", url: `/api/sites/${site.id}/submissions`, headers: { cookie } })).json().submissions;
    expect(subs[0].data["Статус"]).toBe("Оплачено");
    expect(subs[0].data["Способ оплаты"]).toBe("Банковская карта РФ (ЮMoney)");
    expect(subs[0].data["ID платежа"]).toBe("op_real_777");

    // Второй заказ — ручное подтверждение владельцем (на случай localhost без туннеля)
    const order2 = await app.inject({
      method: "POST",
      url: `/api/public/forms/order/${site.id}`,
      payload: { cart_items: [{ name: "Шоколадный круассан", qty: 1 }], customer_name: "Анна", customer_phone: "+79001112200" },
    });
    const orderId2 = order2.json().orderId as string;
    const manual = await app.inject({ method: "POST", url: `/api/sites/${site.id}/orders/${orderId2}/confirm`, headers: { cookie } });
    expect(manual.statusCode).toBe(200);
    expect(manual.json().status).toBe("Оплачено");
  });
});

describe("Оплата тарифов платформы (/billing) через ЮKassa", () => {
  it("редиректит в ЮKassa, запрещает mock-confirm и активирует тариф при возврате/вебхуке", async () => {
    const yk = makeFakeYooKassa();
    const ctx = await createTestApp({
      env: {
        PAYMENTS_MODE: "yookassa",
        YOOKASSA_SHOP_ID: "777000",
        YOOKASSA_SECRET_KEY: "test_platform_secret",
        PUBLIC_WEB_URL: "http://localhost:5173",
      },
      yookassaClient: yk.client,
    });
    app = ctx.app;

    const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email: "pro@example.com", password: "secret123", consent: true } });
    const cookie = sessionCookie(reg);

    const checkout = await app.inject({ method: "POST", url: "/api/billing/checkout", headers: { cookie }, payload: { plan: "pro", months: 1 } });
    expect(checkout.statusCode).toBe(201);
    const { paymentId, confirmationUrl, providerMode } = checkout.json();
    expect(providerMode).toBe("yookassa");
    expect(confirmationUrl).toMatch(/^https:\/\/yoomoney\.ru\/checkout\/payments\/v2\/contract\?orderId=yk_test_1$/);
    expect(yk.createdPayloads[0]?.["returnUrl"]).toBe(`http://localhost:5173/billing/checkout/${paymentId}`);

    // Mock-confirm отключён
    const mockTry = await app.inject({ method: "POST", url: `/api/billing/payments/${paymentId}/confirm`, headers: { cookie }, payload: { success: true } });
    expect(mockTry.statusCode).toBe(404);

    // ЮKassa подтверждает платёж → GET /api/billing/payments/:id активирует тариф (работает и на localhost)
    yk.setPaymentState("yk_test_1", "succeeded");
    const check = await app.inject({ method: "GET", url: `/api/billing/payments/${paymentId}`, headers: { cookie } });
    expect(check.statusCode).toBe(200);
    expect(check.json().payment.status).toBe("paid");
    expect((await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).json().user.plan.code).toBe("pro");
    expect(ctx.sent.some((m) => m.subject?.includes("Оплата тарифа"))).toBe(true);
  });
});
