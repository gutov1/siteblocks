import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { resolveProps, type Block } from "@siteblocks/blocks";
import type { Env } from "../../env.js";
import { HttpError, notFound } from "../../lib/errors.js";
import type { Notifier } from "../../lib/notify.js";
import {
  formatYooKassaMethod,
  normalizeReceiptPhone,
  platformYooKassaConfigured,
  resolveSitePaymentConfig,
  verifyYooMoneyNotificationSignature,
  type StoredSitePayments,
  type YooKassaClient,
  type YooKassaCredentials,
} from "../../lib/payments.js";
import { getActivePlan } from "../../lib/plans.js";
import {
  applyPromoCode,
  buildReceiptItems,
  extractSiteCatalog,
  formatRub,
  parseLegacyProductSummary,
  parsePriceRub,
  priceCartItems,
  type CartItemInput,
  type PricedCartItem,
} from "../../lib/pricing.js";
import type { SitesService } from "../sites/service.js";

/** BR-9: заявки хранятся не более 12 месяцев. */
export const SUBMISSION_TTL_DAYS = 365;
/** FR13-2: не чаще 5 заявок в минуту с одного адреса на один сайт. */
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;
const MAX_VALUE_LENGTH = 2000;

interface FormField {
  label?: string;
  type?: string;
  required?: boolean;
}

export interface SiteNotifications {
  email?: string;
  telegramChatId?: string;
}

interface SiteSettingsShape {
  notifications?: SiteNotifications;
  payments?: StoredSitePayments;
}

export interface OrderMeta {
  provider: "mock" | "yookassa" | "yoomoney";
  amountRub: number;
  providerPaymentId?: string;
  refundId?: string;
  status: string;
}

/** Отделяет публичные русские поля заявки от служебных ключей `_...`. */
export function stripInternalData(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("_")) continue;
    if (v === undefined || v === null) continue;
    out[k] = String(v);
  }
  return out;
}

function extractOrderMeta(raw: Record<string, unknown>): OrderMeta | undefined {
  if (raw["Тип"] !== "Онлайн-заказ") return undefined;
  const providerRaw = raw["_provider"];
  const provider: OrderMeta["provider"] =
    providerRaw === "yookassa" || providerRaw === "yoomoney" || providerRaw === "mock" ? providerRaw : "mock";
  const amountNum = typeof raw["_amountRub"] === "number" ? raw["_amountRub"] : parsePriceRub(raw["Сумма"]);
  return {
    provider,
    amountRub: amountNum,
    providerPaymentId: typeof raw["_providerPaymentId"] === "string" ? raw["_providerPaymentId"] : undefined,
    refundId: typeof raw["_refundId"] === "string" ? raw["_refundId"] : undefined,
    status: String(raw["Статус"] ?? "Ожидает оплаты"),
  };
}

export function createFormsService(deps: {
  prisma: PrismaClient;
  sites: SitesService;
  notifier: Notifier;
  env: Env;
  yookassa: YooKassaClient;
  log?: (m: string) => void;
}) {
  const { prisma, sites, notifier, env, yookassa } = deps;
  const hits = new Map<string, number[]>();
  const apiBase = env.PUBLIC_API_URL.replace(/\/$/, "");

  function rateLimited(key: string): boolean {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    recent.push(now);
    hits.set(key, recent);
    return recent.length > RATE_LIMIT;
  }

  /** Ищет блок формы по id на страницах сайта: нельзя прислать заявку в несуществующую форму. */
  async function findFormBlock(siteId: string, blockId: string) {
    const pages = await prisma.page.findMany({ where: { siteId }, select: { id: true, content: true } });
    for (const page of pages) {
      const block = (page.content as unknown as Block[]).find((b) => b.id === blockId && (b.type === "form" || b.type === "form_inline"));
      if (block) return { pageId: page.id, props: resolveProps(block) };
    }
    return null;
  }

  async function notifyOrderPaid(
    site: { id: string; name: string; userId: string; settings: unknown; user: { email: string } },
    data: Record<string, unknown>,
    method: string,
  ) {
    const settings = (site.settings ?? {}) as SiteSettingsShape;
    const text =
      `💰 Поступила онлайн-оплата заказа!\n` +
      `Сайт: «${site.name}»\n` +
      `Товар: ${String(data["Товар"] || "—")}\n` +
      `Сумма: ${String(data["Сумма"] || "—")}\n` +
      `Покупатель: ${String(data["Покупатель"] || "—")} (${String(data["Телефон"] || "—")})\n` +
      `Способ оплаты: ${method}`;
    const tasks: Promise<void>[] = [
      notifier.email(settings.notifications?.email || site.user.email, `Оплата заказа: ${String(data["Товар"] || "")}`, text),
    ];
    const chatId = settings.notifications?.telegramChatId;
    if (chatId) {
      const plan = await getActivePlan(prisma, site.userId);
      if (plan.code !== "start") tasks.push(notifier.telegram(chatId, text));
    }
    await Promise.allSettled(tasks).then((r) => r.forEach((x) => x.status === "rejected" && deps.log?.(String(x.reason))));
  }

  function resolveYooKassaCredsForOrder(siteSettings: unknown, orderData: Record<string, unknown>): { creds: YooKassaCredentials; sendReceipt: boolean } | null {
    const stored = ((siteSettings ?? {}) as SiteSettingsShape).payments;
    const source = orderData["_yookassaSource"];
    if (source === "platform" && platformYooKassaConfigured(env)) {
      return {
        creds: { shopId: env.YOOKASSA_SHOP_ID!, secretKey: env.YOOKASSA_SECRET_KEY! },
        sendReceipt: env.YOOKASSA_SEND_RECEIPT,
      };
    }
    const resolved = resolveSitePaymentConfig(stored, env);
    if (resolved.provider === "yookassa") {
      return { creds: { shopId: resolved.shopId, secretKey: resolved.secretKey }, sendReceipt: resolved.sendReceipt };
    }
    // Если владелец сменил режим сайта после создания заказа, пробуем сохранённые ключи сайта или платформы
    const fallbackSite = resolveSitePaymentConfig(stored ? { ...stored, mode: "yookassa" } : undefined, env);
    if (fallbackSite.provider === "yookassa") {
      return { creds: { shopId: fallbackSite.shopId, secretKey: fallbackSite.secretKey }, sendReceipt: fallbackSite.sendReceipt };
    }
    if (platformYooKassaConfigured(env)) {
      return {
        creds: { shopId: env.YOOKASSA_SHOP_ID!, secretKey: env.YOOKASSA_SECRET_KEY! },
        sendReceipt: env.YOOKASSA_SEND_RECEIPT,
      };
    }
    return null;
  }

  /**
   * UC-13: прием заявки с опубликованного (или экспортированного) сайта.
   * FR13-1: проверка обязательных полей; FR13-2: защита от спама; BR-9: только с согласием на обработку ПДн.
   */
  async function submit(siteId: string, body: Record<string, unknown>, ip: string): Promise<"ok" | "spam"> {
    const site = await prisma.site.findFirst({ where: { id: siteId, status: { not: "deleted" } }, include: { user: true } });
    if (!site) throw notFound("Сайт");
    if (typeof body["website"] === "string" && body["website"] !== "") return "spam";
    if (rateLimited(`${ip}:${siteId}`)) throw new HttpError(429, "Слишком много заявок. Попробуйте через минуту");

    const blockId = typeof body["_block"] === "string" ? body["_block"] : "";
    const form = await findFormBlock(siteId, blockId);
    if (!form) throw new HttpError(400, "Форма не найдена");
    const consent = body["_consent"];
    if (!(consent === "on" || consent === true || consent === "true")) {
      throw new HttpError(400, "Необходимо согласие на обработку персональных данных");
    }

    const fields = (Array.isArray(form.props["fields"]) ? form.props["fields"] : []) as FormField[];
    const data: Record<string, string> = {};
    for (const [i, f] of fields.entries()) {
      const raw = body[`f${i}`];
      const value = typeof raw === "string" ? raw.trim().slice(0, MAX_VALUE_LENGTH) : "";
      if (f.required && !value) throw new HttpError(400, `Заполните поле «${f.label ?? `поле ${i + 1}`}»`);
      if (value && f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) throw new HttpError(400, "Некорректный e-mail");
      data[f.label || `Поле ${i + 1}`] = value;
    }

    await prisma.formSubmission.create({
      data: { siteId, pageId: form.pageId, formBlockId: blockId, data: data as Prisma.InputJsonValue },
    });

    const settings = (site.settings ?? {}) as SiteSettingsShape;
    const text = `Новая заявка с сайта «${site.name}»:\n${Object.entries(data)
      .map(([k, v]) => `${k}: ${v || "—"}`)
      .join("\n")}`;
    const tasks: Promise<void>[] = [notifier.email(settings.notifications?.email || site.user.email, `Заявка с сайта «${site.name}»`, text)];
    const chatId = settings.notifications?.telegramChatId;
    if (chatId) {
      const plan = await getActivePlan(prisma, site.userId);
      if (plan.code !== "start") tasks.push(notifier.telegram(chatId, text));
    }
    await Promise.allSettled(tasks).then((r) => r.forEach((x) => x.status === "rejected" && deps.log?.(String(x.reason))));
    return "ok";
  }

  /**
   * Оформление онлайн-заказа с витрины товаров.
   * Пересчитывает цены и промокоды на сервере по каталогу сайта и инициирует платёж (ЮKassa / ЮMoney / mock).
   */
  async function createOrder(siteId: string, body: Record<string, unknown>, ip: string) {
    const site = await prisma.site.findFirst({ where: { id: siteId, status: { not: "deleted" } }, include: { user: true } });
    if (!site) throw notFound("Сайт");
    if (rateLimited(`${ip}:${siteId}`)) throw new HttpError(429, "Слишком много запросов. Попробуйте через минуту");

    const blockId = String(body["_block"] ?? "catalog").slice(0, 36);
    const customerName = String(body["customer_name"] ?? "").trim().slice(0, 200);
    const customerPhone = String(body["customer_phone"] ?? "").trim().slice(0, 64);
    const customerAddress = String(body["customer_address"] ?? "").trim().slice(0, 500);
    const customerDelivery = String(body["customer_delivery"] ?? "").trim().slice(0, 100) || "Курьерская доставка";
    const rawPromocode = String(body["customer_promocode"] ?? "").trim().slice(0, 64);

    if (!customerName) throw new HttpError(400, "Укажите ваше имя");
    if (!customerPhone) throw new HttpError(400, "Укажите контактный телефон");

    const pages = await prisma.page.findMany({ where: { siteId }, select: { id: true, content: true } });
    let pageId: string | null = pages[0]?.id ?? null;
    for (const page of pages) {
      const block = (page.content as unknown as Block[]).find((b) => b.id === blockId);
      if (block) {
        pageId = page.id;
        break;
      }
    }

    const siteSettings = (site.settings ?? {}) as SiteSettingsShape;
    const paymentConfig = resolveSitePaymentConfig(siteSettings.payments, env);
    const catalog = extractSiteCatalog(pages);

    // Разбираем структурированную корзину, если она пришла от CART_SCRIPT
    let rawCartItems: CartItemInput[] | null = null;
    if (Array.isArray(body["cart_items"])) {
      rawCartItems = body["cart_items"] as CartItemInput[];
    } else if (typeof body["cart_items"] === "string" && body["cart_items"].trim()) {
      try {
        const parsed = JSON.parse(body["cart_items"]);
        if (Array.isArray(parsed)) rawCartItems = parsed as CartItemInput[];
      } catch {
        throw new HttpError(400, "Некорректный формат корзины");
      }
    }

    let productSummary = String(body["product_name"] ?? "").trim() || "Товар";
    let totalRub = 0;
    let promoLabel = "";
    let pricedItems: PricedCartItem[] = [];

    // Если сайт был опубликован до появления поля `cart_items`, разбираем `product_name` вида «Заказ (N поз.): Товар x2, ...»
    if ((!rawCartItems || rawCartItems.length === 0) && catalog.size > 0) {
      const legacyItems = parseLegacyProductSummary(productSummary);
      if (legacyItems.length > 0) {
        rawCartItems = legacyItems;
      }
    }

    if (rawCartItems && rawCartItems.length > 0) {
      try {
        const priced = priceCartItems(rawCartItems, catalog, rawPromocode);
        pricedItems = priced.items;
        totalRub = priced.totalRub;
        productSummary = priced.summary;
        promoLabel = priced.promo?.label ?? "";
      } catch (err) {
        throw new HttpError(400, err instanceof Error ? err.message : "Ошибка расчёта заказа");
      }
    } else if (catalog.size > 0) {
      // Если сайт содержит каталог, пытаемся найти товар по названию; для реальных шлюзов не доверяем клиентской цене
      const direct = catalog.get(productSummary.trim().replace(/\s+/g, " ").toLowerCase());
      if (direct) {
        const promo = applyPromoCode(rawPromocode, direct.priceRub);
        totalRub = Math.max(1, Math.round((direct.priceRub - (promo?.discountRub ?? 0)) * 100) / 100);
        promoLabel = promo?.label ?? "";
        pricedItems = [{ name: direct.name, qty: 1, unitPriceRub: direct.priceRub, lineTotalRub: direct.priceRub }];
      } else if (paymentConfig.provider !== "mock") {
        throw new HttpError(400, "Не удалось проверить стоимость товаров на сервере. Обновите страницу сайта и оформите заказ из корзины");
      } else {
        totalRub = parsePriceRub(body["product_price"]);
        promoLabel = rawPromocode;
      }
    } else {
      // Сайт без товарных блоков (например, минимальный тест)
      totalRub = parsePriceRub(body["product_price"]);
      promoLabel = rawPromocode;
    }

    if (paymentConfig.provider !== "mock" && totalRub < 1) {
      throw new HttpError(400, "Сумма заказа для онлайн-оплаты должна быть не меньше 1 ₽");
    }

    const formattedPrice = totalRub > 0 ? formatRub(totalRub) : String(body["product_price"] ?? "").trim() || "0 ₽";
    const providerLabel =
      paymentConfig.provider === "yookassa" ? "ЮKassa" : paymentConfig.provider === "yoomoney" ? "ЮMoney" : "Тестовый эквайринг";

    const initialData: Record<string, unknown> = {
      Тип: "Онлайн-заказ",
      Товар: productSummary,
      Сумма: formattedPrice,
      Статус: "Ожидает оплаты",
      Провайдер: providerLabel,
      Покупатель: customerName,
      Телефон: customerPhone,
      "Способ получения": customerDelivery,
      "Адрес / Комментарий": customerAddress || (customerDelivery === "Самовывоз" ? "Самовывоз" : "Курьерская доставка"),
      ...(promoLabel ? { Промокод: promoLabel } : {}),
      _provider: paymentConfig.provider,
      _amountRub: totalRub,
      ...(pricedItems.length > 0 ? { _items: pricedItems } : {}),
      ...(paymentConfig.provider === "yookassa" ? { _yookassaSource: paymentConfig.source } : {}),
      ...(paymentConfig.provider === "yoomoney" ? { _yoomoneyWallet: paymentConfig.wallet } : {}),
    };

    const submission = await prisma.formSubmission.create({
      data: {
        siteId,
        pageId,
        formBlockId: blockId,
        data: initialData as Prisma.InputJsonValue,
      },
    });

    const localPayUrl = `/api/public/pay/${submission.id}`;

    if (paymentConfig.provider === "yookassa") {
      const returnUrl = `${apiBase}/api/public/pay/${submission.id}`;
      const receiptPhone = normalizeReceiptPhone(customerPhone);
      const receipt =
        paymentConfig.sendReceipt && receiptPhone
          ? {
              customer: { phone: receiptPhone },
              items: buildReceiptItems(pricedItems, totalRub),
            }
          : undefined;

      const yk = await yookassa.createPayment(
        { shopId: paymentConfig.shopId, secretKey: paymentConfig.secretKey },
        {
          amountRub: totalRub,
          returnUrl,
          description: `Заказ #${submission.id.slice(0, 8).toUpperCase()} — ${site.name}`,
          metadata: { kind: "site_order", orderId: submission.id, siteId: site.id },
          idempotenceKey: submission.id,
          receipt,
        },
      );

      const confirmationUrl = yk.confirmation?.confirmation_url;
      if (!confirmationUrl) {
        throw new HttpError(502, "ЮKassa не вернула ссылку для перехода к оплате");
      }

      const updatedData: Record<string, unknown> = {
        ...initialData,
        "ID платежа": yk.id,
        _providerPaymentId: yk.id,
        _paymentUrl: confirmationUrl,
      };
      await prisma.formSubmission.update({
        where: { id: submission.id },
        data: { data: updatedData as Prisma.InputJsonValue },
      });

      return { orderId: submission.id, site, payUrl: confirmationUrl, localPayUrl, provider: "yookassa" as const };
    }

    return { orderId: submission.id, site, payUrl: localPayUrl, localPayUrl, provider: paymentConfig.provider };
  }

  async function getOrder(orderId: string) {
    const submission = await prisma.formSubmission.findUnique({
      where: { id: orderId },
      include: { site: { include: { user: true } } },
    });
    if (!submission) throw notFound("Заказ");
    return submission;
  }

  /** Создаёт повторный платёж в ЮKassa для отменённого/ожидающего заказа. */
  async function retryYooKassaOrder(orderId: string) {
    const order = await getOrder(orderId);
    const data = (order.data ?? {}) as Record<string, unknown>;
    if (data["Статус"] === "Оплачено") {
      return { redirectUrl: `/api/public/pay/${order.id}` };
    }
    const credsInfo = resolveYooKassaCredsForOrder(order.site.settings, data);
    if (!credsInfo) throw new HttpError(400, "ЮKassa не настроена для этого сайта");

    const amountRub = typeof data["_amountRub"] === "number" ? data["_amountRub"] : parsePriceRub(data["Сумма"]);
    if (amountRub < 1) throw new HttpError(400, "Некорректная сумма заказа");

    const pricedItems = Array.isArray(data["_items"]) ? (data["_items"] as PricedCartItem[]) : [];
    const receiptPhone = normalizeReceiptPhone(String(data["Телефон"] ?? ""));
    const receipt =
      credsInfo.sendReceipt && receiptPhone
        ? { customer: { phone: receiptPhone }, items: buildReceiptItems(pricedItems, amountRub) }
        : undefined;

    const yk = await yookassa.createPayment(credsInfo.creds, {
      amountRub,
      returnUrl: `${apiBase}/api/public/pay/${order.id}`,
      description: `Заказ #${order.id.slice(0, 8).toUpperCase()} — ${order.site.name}`,
      metadata: { kind: "site_order", orderId: order.id, siteId: order.siteId },
      idempotenceKey: randomUUID(),
      receipt,
    });

    const confirmationUrl = yk.confirmation?.confirmation_url;
    if (!confirmationUrl) throw new HttpError(502, "ЮKassa не вернула ссылку для оплаты");

    const updatedData: Record<string, unknown> = {
      ...data,
      Статус: "Ожидает оплаты",
      "ID платежа": yk.id,
      _provider: "yookassa",
      _providerPaymentId: yk.id,
      _paymentUrl: confirmationUrl,
    };
    await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
    return { redirectUrl: confirmationUrl };
  }

  /**
   * Синхронизирует статус заказа напрямую с API ЮKassa (GET /v3/payments/{id}).
   * Идемпотентен: повторные вызовы не дублируют уведомления.
   */
  async function syncYooKassaOrder(orderId: string) {
    const order = await getOrder(orderId);
    const data = (order.data ?? {}) as Record<string, unknown>;
    const providerPaymentId = typeof data["_providerPaymentId"] === "string" ? data["_providerPaymentId"] : "";
    if (data["_provider"] !== "yookassa" || !providerPaymentId) {
      return { order, data, changed: false };
    }
    if (data["Статус"] === "Возврат") {
      return { order, data, changed: false };
    }

    const credsInfo = resolveYooKassaCredsForOrder(order.site.settings, data);
    if (!credsInfo) return { order, data, changed: false };

    const remote = await yookassa.getPayment(credsInfo.creds, providerPaymentId);
    if (remote.status === "succeeded" && data["Статус"] !== "Оплачено") {
      const method = formatYooKassaMethod(remote.payment_method);
      const updatedData: Record<string, unknown> = {
        ...data,
        Статус: "Оплачено",
        "Способ оплаты": method,
        "ID платежа": remote.id,
        "Оплачено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
      };
      await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
      await notifyOrderPaid(order.site, updatedData, method);
      return { order, data: updatedData, changed: true };
    }

    if (remote.status === "canceled" && data["Статус"] === "Ожидает оплаты") {
      const updatedData: Record<string, unknown> = {
        ...data,
        Статус: "Отменено",
      };
      await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
      return { order, data: updatedData, changed: true };
    }

    return { order, data, changed: false };
  }

  /** Подтверждение заказа во встроенном тестовом режиме (только _provider === "mock"). */
  async function confirmOrderPayment(orderId: string, method = "Банковская карта") {
    const submission = await getOrder(orderId);
    const existingData = (submission.data ?? {}) as Record<string, unknown>;
    const provider = existingData["_provider"] ?? "mock";
    if (provider !== "mock") {
      throw new HttpError(403, "Этот заказ оплачивается через внешний платёжный шлюз");
    }
    if (existingData["Статус"] === "Оплачено") {
      return { submission, site: submission.site, data: existingData };
    }

    const updatedData: Record<string, unknown> = {
      ...existingData,
      Статус: "Оплачено",
      "Способ оплаты": method,
      "Оплачено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
    };

    await prisma.formSubmission.update({
      where: { id: orderId },
      data: { data: updatedData as Prisma.InputJsonValue },
    });

    await notifyOrderPaid(submission.site, updatedData, method);
    return { submission, site: submission.site, data: updatedData };
  }

  /** Обработка HTTP-уведомления (webhook) от ЮMoney Quickpay с проверкой SHA-1 подписи. */
  async function handleYooMoneyWebhook(body: Record<string, unknown>) {
    const label = String(body["label"] ?? "").trim();
    if (!label) throw new HttpError(400, "Отсутствует метка заказа (label)");

    const order = await prisma.formSubmission.findUnique({
      where: { id: label },
      include: { site: { include: { user: true } } },
    });
    if (!order) throw notFound("Заказ");

    const siteSettings = (order.site.settings ?? {}) as SiteSettingsShape;
    const resolved = resolveSitePaymentConfig(siteSettings.payments, env);
    if (resolved.provider !== "yoomoney" || !resolved.notificationSecret) {
      throw new HttpError(403, "Секретное слово HTTP-уведомлений ЮMoney не настроено для этого сайта");
    }

    if (!verifyYooMoneyNotificationSignature(body, resolved.notificationSecret)) {
      throw new HttpError(403, "Неверная подпись уведомления ЮMoney");
    }

    // Не подтверждаем переводы с протекцией, непринятые переводы или не в рублях (643)
    if (String(body["unaccepted"]) === "true" || String(body["codepro"]) === "true") {
      return { ok: true, ignored: true };
    }
    if (String(body["currency"] ?? "643") !== "643") {
      return { ok: true, ignored: true };
    }

    const existingData = (order.data ?? {}) as Record<string, unknown>;
    if (existingData["Статус"] === "Оплачено" || existingData["Статус"] === "Возврат") {
      return { ok: true, alreadyPaid: true };
    }

    const expectedRub = typeof existingData["_amountRub"] === "number" ? existingData["_amountRub"] : parsePriceRub(existingData["Сумма"]);
    const withdrawAmount = Number(body["withdraw_amount"] ?? 0);
    const netAmount = Number(body["amount"] ?? 0);
    // withdraw_amount — сумма, списанная с покупателя; если не передана, учитываем комиссию ЮMoney (~3%)
    const paidEnough =
      expectedRub <= 0 ||
      (Number.isFinite(withdrawAmount) && withdrawAmount >= expectedRub - 0.01) ||
      (Number.isFinite(netAmount) && netAmount >= expectedRub * 0.94);

    if (!paidEnough) {
      throw new HttpError(400, "Сумма платежа ЮMoney меньше суммы заказа");
    }

    const notifType = String(body["notification_type"] ?? "");
    const method = notifType === "p2p-incoming" ? "Кошелёк ЮMoney" : "Банковская карта РФ (ЮMoney)";
    const operationId = String(body["operation_id"] ?? "");

    const updatedData: Record<string, unknown> = {
      ...existingData,
      Статус: "Оплачено",
      "Способ оплаты": method,
      ...(operationId ? { "ID платежа": operationId, _providerPaymentId: operationId } : {}),
      "Оплачено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
    };

    await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
    await notifyOrderPaid(order.site, updatedData, method);
    return { ok: true, orderId: order.id };
  }

  // ------------------------------------------------------------------ действия владельца сайта в кабинете

  async function getOwnedOrder(userId: string, siteId: string, orderId: string) {
    await sites.getOwnedSite(userId, siteId);
    const order = await prisma.formSubmission.findFirst({
      where: { id: orderId, siteId },
      include: { site: { include: { user: true } } },
    });
    if (!order) throw notFound("Заказ");
    return order;
  }

  async function syncOrderByOwner(userId: string, siteId: string, orderId: string) {
    await getOwnedOrder(userId, siteId, orderId);
    const res = await syncYooKassaOrder(orderId);
    return { status: String(res.data["Статус"] ?? "Ожидает оплаты"), changed: res.changed };
  }

  async function confirmOrderManually(userId: string, siteId: string, orderId: string) {
    const order = await getOwnedOrder(userId, siteId, orderId);
    const existingData = (order.data ?? {}) as Record<string, unknown>;
    if (existingData["Статус"] === "Оплачено") {
      return { status: "Оплачено" };
    }
    if (existingData["Статус"] === "Возврат") {
      throw new HttpError(409, "По этому заказу уже оформлен возврат");
    }
    const provider = existingData["_provider"];
    const method = provider === "yoomoney" ? "ЮMoney (подтверждено вручную)" : "Подтверждено вручную";
    const updatedData: Record<string, unknown> = {
      ...existingData,
      Статус: "Оплачено",
      "Способ оплаты": method,
      "Оплачено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
    };
    await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
    await notifyOrderPaid(order.site, updatedData, method);
    return { status: "Оплачено" };
  }

  async function refundOrderByOwner(userId: string, siteId: string, orderId: string) {
    const order = await getOwnedOrder(userId, siteId, orderId);
    const existingData = (order.data ?? {}) as Record<string, unknown>;
    if (existingData["Статус"] !== "Оплачено") {
      throw new HttpError(409, "Возврат возможен только для оплаченного заказа");
    }
    const providerPaymentId = typeof existingData["_providerPaymentId"] === "string" ? existingData["_providerPaymentId"] : "";
    if (existingData["_provider"] !== "yookassa" || !providerPaymentId) {
      throw new HttpError(400, "Автоматический возврат через API доступен только для заказов, оплаченных через ЮKassa");
    }

    const credsInfo = resolveYooKassaCredsForOrder(order.site.settings, existingData);
    if (!credsInfo) throw new HttpError(400, "Ключи ЮKassa не настроены для этого сайта");

    const amountRub = typeof existingData["_amountRub"] === "number" ? existingData["_amountRub"] : parsePriceRub(existingData["Сумма"]);
    if (amountRub < 1) throw new HttpError(400, "Некорректная сумма заказа для возврата");

    const refund = await yookassa.createRefund(credsInfo.creds, {
      paymentId: providerPaymentId,
      amountRub,
      description: `Возврат заказа #${order.id.slice(0, 8).toUpperCase()}`,
      idempotenceKey: `refund_${order.id}`,
    });

    if (refund.status === "canceled") {
      throw new HttpError(400, "ЮKassa отклонила возврат платежа");
    }

    const updatedData: Record<string, unknown> = {
      ...existingData,
      Статус: "Возврат",
      "ID возврата": refund.id,
      "Возвращено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
      _refundId: refund.id,
    };
    await prisma.formSubmission.update({ where: { id: order.id }, data: { data: updatedData as Prisma.InputJsonValue } });
    return { status: "Возврат", refundId: refund.id };
  }

  /** UC-11, FR11-1: заявки сайта с фильтром по периоду и форме. */
  async function list(userId: string, siteId: string, filter: { from?: Date; to?: Date; form?: string }) {
    await sites.getOwnedSite(userId, siteId);
    const rows = await prisma.formSubmission.findMany({
      where: {
        siteId,
        ...(filter.form ? { formBlockId: filter.form } : {}),
        createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
      include: { page: { select: { title: true } } },
    });
    return rows.map((r) => {
      const raw = (r.data ?? {}) as Record<string, unknown>;
      return {
        id: r.id,
        createdAt: r.createdAt,
        page: r.page?.title ?? "—",
        formBlockId: r.formBlockId,
        data: stripInternalData(raw),
        meta: extractOrderMeta(raw),
      };
    });
  }

  /** FR11-2: выгрузка в CSV (UTF-8 с BOM, разделитель «;» — так файл корректно открывается в Excel). */
  async function csv(userId: string, siteId: string, filter: { from?: Date; to?: Date; form?: string }) {
    const rows = await list(userId, siteId, filter);
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      ["Дата", "Страница", ...columns].map(cell).join(";"),
      ...rows.map((r) =>
        [r.createdAt.toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }), r.page, ...columns.map((c) => r.data[c] ?? "")].map(cell).join(";"),
      ),
    ];
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  return {
    submit,
    createOrder,
    getOrder,
    retryYooKassaOrder,
    syncYooKassaOrder,
    confirmOrderPayment,
    handleYooMoneyWebhook,
    syncOrderByOwner,
    confirmOrderManually,
    refundOrderByOwner,
    list,
    csv,
  };
}

export type FormsService = ReturnType<typeof createFormsService>;
