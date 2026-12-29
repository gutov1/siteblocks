import { Prisma, type PrismaClient } from "@prisma/client";
import { resolveProps, type Block } from "@siteblocks/blocks";
import { HttpError, notFound } from "../../lib/errors.js";
import type { Notifier } from "../../lib/notify.js";
import { getActivePlan } from "../../lib/plans.js";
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

export function createFormsService(deps: { prisma: PrismaClient; sites: SitesService; notifier: Notifier; log?: (m: string) => void }) {
  const { prisma, sites, notifier } = deps;
  const hits = new Map<string, number[]>();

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

  /**
   * UC-13: прием заявки с опубликованного (или экспортированного) сайта.
   * FR13-1: проверка обязательных полей; FR13-2: защита от спама; BR-9: только с согласием на обработку ПДн.
   * Возвращает "spam", если сработала ловушка, — боту отвечаем «успешно», но ничего не сохраняем.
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

    // FR13-3 / FR10-3: уведомление владельцу (e-mail всегда, Telegram — на тарифах «Бизнес» и «Про»)
    const settings = (site.settings ?? {}) as { notifications?: SiteNotifications };
    const text = `Новая заявка с сайта «${site.name}»:\n${Object.entries(data).map(([k, v]) => `${k}: ${v || "—"}`).join("\n")}`;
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
   * Оформление онлайн-заказа с витрины товаров (каталога).
   * Сохраняет заказ со статусом «Ожидает оплаты» и возвращает id заказа.
   */
  async function createOrder(siteId: string, body: Record<string, unknown>, ip: string) {
    const site = await prisma.site.findFirst({ where: { id: siteId, status: { not: "deleted" } }, include: { user: true } });
    if (!site) throw notFound("Сайт");
    if (rateLimited(`${ip}:${siteId}`)) throw new HttpError(429, "Слишком много запросов. Попробуйте через минуту");

    const blockId = String(body["_block"] ?? "catalog");
    const productName = String(body["product_name"] ?? "").trim() || "Товар";
    const productPrice = String(body["product_price"] ?? "").trim() || "0 ₽";
    const customerName = String(body["customer_name"] ?? "").trim();
    const customerPhone = String(body["customer_phone"] ?? "").trim();
    const customerAddress = String(body["customer_address"] ?? "").trim();
    const customerDelivery = String(body["customer_delivery"] ?? "").trim() || "Курьерская доставка";
    const customerPromocode = String(body["customer_promocode"] ?? "").trim();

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

    const submission = await prisma.formSubmission.create({
      data: {
        siteId,
        pageId,
        formBlockId: blockId,
        data: {
          "Тип": "Онлайн-заказ",
          "Товар": productName,
          "Сумма": productPrice,
          "Статус": "Ожидает оплаты",
          "Покупатель": customerName,
          "Телефон": customerPhone,
          "Способ получения": customerDelivery,
          "Адрес / Комментарий": customerAddress || (customerDelivery === "Самовывоз" ? "Самовывоз" : "Курьерская доставка"),
          ...(customerPromocode ? { "Промокод": customerPromocode } : {}),
        } as Prisma.InputJsonValue,
      },
    });

    return { orderId: submission.id, site };
  }

  async function getOrder(orderId: string) {
    const submission = await prisma.formSubmission.findUnique({
      where: { id: orderId },
      include: { site: true },
    });
    if (!submission) throw notFound("Заказ");
    return submission;
  }

  async function confirmOrderPayment(orderId: string, method = "Банковская карта") {
    const submission = await prisma.formSubmission.findUnique({
      where: { id: orderId },
      include: { site: { include: { user: true } } },
    });
    if (!submission) throw notFound("Заказ");
    const existingData = (submission.data ?? {}) as Record<string, string>;
    const updatedData: Record<string, string> = {
      ...existingData,
      "Статус": "Оплачено",
      "Способ оплаты": method,
      "Оплачено в": new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
    };

    await prisma.formSubmission.update({
      where: { id: orderId },
      data: { data: updatedData as Prisma.InputJsonValue },
    });

    // Уведомление владельцу сайта о полученной оплате
    const site = submission.site;
    const settings = (site.settings ?? {}) as { notifications?: SiteNotifications };
    const text = `💰 Поступила онлайн-оплата заказа!\nСайт: «${site.name}»\nТовар: ${updatedData["Товар"] || "—"}\nСумма: ${updatedData["Сумма"] || "—"}\nПокупатель: ${updatedData["Покупатель"] || "—"} (${updatedData["Телефон"] || "—"})\nСпособ оплаты: ${method}`;
    const tasks: Promise<void>[] = [notifier.email(settings.notifications?.email || site.user.email, `Оплата заказа: ${updatedData["Товар"]}`, text)];
    const chatId = settings.notifications?.telegramChatId;
    if (chatId) {
      const plan = await getActivePlan(prisma, site.userId);
      if (plan.code !== "start") tasks.push(notifier.telegram(chatId, text));
    }
    await Promise.allSettled(tasks).then((r) => r.forEach((x) => x.status === "rejected" && deps.log?.(String(x.reason))));

    return { submission, site, data: updatedData };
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
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      page: r.page?.title ?? "—",
      formBlockId: r.formBlockId,
      data: r.data as Record<string, string>,
    }));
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
    return "﻿" + lines.join("\r\n") + "\r\n";
  }

  return { submit, createOrder, getOrder, confirmOrderPayment, list, csv };
}

export type FormsService = ReturnType<typeof createFormsService>;
