import { randomUUID } from "node:crypto";
import type { Plan, PrismaClient } from "@prisma/client";
import type { Env } from "../../env.js";
import { HttpError, notFound } from "../../lib/errors.js";
import type { Notifier } from "../../lib/notify.js";
import { platformYooKassaConfigured, type YooKassaClient } from "../../lib/payments.js";
import { getActivePlan } from "../../lib/plans.js";

/** BR-4: годовая подписка — месячная цена × 12 со скидкой 20 %. */
export const YEAR_DISCOUNT = 0.2;
/** BR-5: собственный домен отключается через 7 дней после окончания оплаченного периода. */
export const GRACE_DAYS = 7;
/** FR8-4: напоминание за 3 дня до окончания подписки. */
export const REMIND_DAYS = 3;

export function periodPrice(plan: Pick<Plan, "priceMonth">, months: 1 | 12): number {
  const month = Number(plan.priceMonth);
  return months === 12 ? Math.round(month * 12 * (1 - YEAR_DISCOUNT)) : month;
}

/**
 * Платежный сервис (SI-3).
 * Поддерживает два режима:
 * - mock: имитация оплаты на тестовой странице платформы;
 * - yookassa: реальный шлюз ЮKassa API v3 (редирект + синхронизация на return_url + webhook).
 */
export interface PaymentProvider {
  readonly mode: "mock" | "yookassa";
  createPayment(input: {
    paymentId: string;
    amount: number;
    description: string;
    returnUrl: string;
    customerEmail?: string;
  }): Promise<{ providerPaymentId: string; confirmationUrl: string }>;
  getPaymentStatus?(providerPaymentId: string): Promise<{ status: "pending" | "paid" | "declined" }>;
}

export function mockPaymentProvider(): PaymentProvider {
  return {
    mode: "mock",
    async createPayment({ paymentId }) {
      return { providerPaymentId: `mock_${randomUUID()}`, confirmationUrl: `/billing/checkout/${paymentId}` };
    },
  };
}

export function yooKassaPaymentProvider(yookassa: YooKassaClient, env: Env): PaymentProvider {
  const creds = { shopId: env.YOOKASSA_SHOP_ID!, secretKey: env.YOOKASSA_SECRET_KEY! };
  return {
    mode: "yookassa",
    async createPayment({ paymentId, amount, description, returnUrl, customerEmail }) {
      const receipt =
        env.YOOKASSA_SEND_RECEIPT && customerEmail
          ? {
              customer: { email: customerEmail },
              items: [
                {
                  description: description.slice(0, 128),
                  quantity: "1.00",
                  amount: { value: amount.toFixed(2), currency: "RUB" as const },
                  vat_code: 1,
                  payment_mode: "full_payment",
                  payment_subject: "service",
                },
              ],
            }
          : undefined;

      const created = await yookassa.createPayment(creds, {
        amountRub: amount,
        returnUrl,
        description,
        metadata: { kind: "billing", paymentId },
        idempotenceKey: paymentId,
        receipt,
      });

      const confirmationUrl = created.confirmation?.confirmation_url;
      if (!confirmationUrl) {
        throw new HttpError(502, "ЮKassa не вернула ссылку для перехода к оплате");
      }
      return { providerPaymentId: created.id, confirmationUrl };
    },

    async getPaymentStatus(providerPaymentId) {
      const p = await yookassa.getPayment(creds, providerPaymentId);
      if (p.status === "succeeded") return { status: "paid" };
      if (p.status === "canceled") return { status: "declined" };
      return { status: "pending" };
    },
  };
}

export function defaultBillingProvider(env: Env, yookassa: YooKassaClient): PaymentProvider {
  return platformYooKassaConfigured(env) ? yooKassaPaymentProvider(yookassa, env) : mockPaymentProvider();
}

const addMonths = (date: Date, months: number) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

export function createBillingService(deps: {
  prisma: PrismaClient;
  provider: PaymentProvider;
  notifier: Notifier;
  mockPayments: boolean;
  publicWebUrl?: string;
}) {
  const { prisma, provider, notifier } = deps;
  const webBase = (deps.publicWebUrl ?? "http://localhost:5173").replace(/\/$/, "");

  async function plans() {
    const list = await prisma.plan.findMany({ orderBy: { priceMonth: "asc" } });
    return list.map((p) => ({
      code: p.code,
      name: p.name,
      priceMonth: Number(p.priceMonth),
      priceYear: periodPrice(p, 12),
      maxSites: p.maxSites,
      customDomain: p.customDomain,
      exportAllowed: p.exportAllowed,
    }));
  }

  async function overview(userId: string) {
    const plan = await getActivePlan(prisma, userId);
    const sub = await prisma.subscription.findFirst({ where: { userId, status: "active" }, orderBy: { startedAt: "desc" } });
    const payments = await prisma.payment.findMany({
      where: { subscription: { userId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { subscription: { include: { plan: true } } },
    });
    return {
      plan: { code: plan.code, name: plan.name },
      expiresAt: sub?.expiresAt ?? null,
      providerMode: provider.mode,
      payments: payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        status: p.status,
        plan: p.subscription.plan.name,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
      })),
    };
  }

  /** UC-8, шаги 3–4: выбор тарифа и периода, создание платежа у платежного сервиса. */
  async function checkout(userId: string, planCode: string, months: 1 | 12) {
    const plan = await prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan) throw notFound("Тариф");
    if (Number(plan.priceMonth) === 0) throw new HttpError(400, "Бесплатный тариф не требует оплаты");
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    const amount = periodPrice(plan, months);

    // подписка создается сразу, но становится активной только после оплаты
    const sub = await prisma.subscription.create({
      data: { userId, planId: plan.id, status: "canceled", expiresAt: addMonths(new Date(), months) },
    });
    const payment = await prisma.payment.create({ data: { subscriptionId: sub.id, amount } });
    const created = await provider.createPayment({
      paymentId: payment.id,
      amount,
      description: `SiteBlocks, тариф «${plan.name}», ${months === 12 ? "12 месяцев" : "1 месяц"}`,
      returnUrl: `${webBase}/billing/checkout/${payment.id}`,
      customerEmail: user?.email,
    });
    await prisma.payment.update({ where: { id: payment.id }, data: { providerPaymentId: created.providerPaymentId } });
    return { paymentId: payment.id, amount, confirmationUrl: created.confirmationUrl, providerMode: provider.mode };
  }

  /** Идемпотентно применяет подтверждённый статус платежа (используется и webhook-ом, и синхронизацией). */
  async function applyFinalStatus(paymentId: string, outcome: "paid" | "declined") {
    const p = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { subscription: { include: { plan: true, user: true } } },
    });
    if (!p) throw notFound("Платеж");
    if (p.status !== "created") {
      return { status: p.status as "paid" | "declined" | "refunded" };
    }

    if (outcome === "declined") {
      await prisma.payment.update({ where: { id: p.id }, data: { status: "declined" } });
      return { status: "declined" as const };
    }

    const userId = p.subscription.userId;
    await prisma.$transaction([
      prisma.subscription.updateMany({ where: { userId, status: "active" }, data: { status: "canceled" } }),
      prisma.subscription.update({ where: { id: p.subscriptionId }, data: { status: "active", startedAt: new Date() } }),
      prisma.payment.update({ where: { id: p.id }, data: { status: "paid", paidAt: new Date() } }),
    ]);

    await notifier.email(
      p.subscription.user.email,
      "Оплата тарифа SiteBlocks",
      `Тариф «${p.subscription.plan.name}» оплачен. Сумма: ${Number(p.amount)} руб. Действует до ${p.subscription.expiresAt?.toLocaleDateString("ru-RU")}.\nЧек: № ${p.providerPaymentId}`,
    );
    return { status: "paid" as const };
  }

  /** Запрашивает актуальный статус платежа у ЮKassa (работает и на localhost при возврате пользователя). */
  async function syncPaymentInternal(p: { id: string; status: string; providerPaymentId: string | null }) {
    if (p.status !== "created" || !p.providerPaymentId || !provider.getPaymentStatus) {
      return p.status;
    }
    const remote = await provider.getPaymentStatus(p.providerPaymentId);
    if (remote.status === "paid" || remote.status === "declined") {
      const applied = await applyFinalStatus(p.id, remote.status);
      return applied.status;
    }
    return "created";
  }

  async function payment(userId: string, paymentId: string) {
    const p = await prisma.payment.findFirst({
      where: { id: paymentId, subscription: { userId } },
      include: { subscription: { include: { plan: true } } },
    });
    if (!p) throw notFound("Платеж");
    let status: string = p.status;
    if (status === "created" && provider.getPaymentStatus && p.providerPaymentId) {
      try {
        status = await syncPaymentInternal(p);
      } catch {
        // если ЮKassa временно недоступна, показываем текущее состояние в БД
      }
    }
    return {
      id: p.id,
      amount: Number(p.amount),
      status,
      plan: p.subscription.plan.name,
      expiresAt: p.subscription.expiresAt,
      providerMode: provider.mode,
    };
  }

  async function syncPayment(userId: string, paymentId: string) {
    const p = await prisma.payment.findFirst({
      where: { id: paymentId, subscription: { userId } },
    });
    if (!p) throw notFound("Платеж");
    const status = await syncPaymentInternal(p);
    return { status };
  }

  /** Обработка webhook от ЮKassa: находим платёж по providerPaymentId и перепроверяем его через API ЮKassa. */
  async function syncByProviderPaymentId(providerPaymentId: string): Promise<boolean> {
    const p = await prisma.payment.findUnique({ where: { providerPaymentId } });
    if (!p) return false;
    await syncPaymentInternal(p);
    return true;
  }

  /**
   * UC-8, шаг 5 / FR8-3: подтверждение оплаты (в режиме mock).
   * success = false — имитация отказа банка (альтернативный поток UC-8).
   */
  async function confirm(userId: string, paymentId: string, success: boolean) {
    if (!deps.mockPayments) throw new HttpError(404, "Не найдено");
    const p = await prisma.payment.findFirst({
      where: { id: paymentId, subscription: { userId } },
    });
    if (!p) throw notFound("Платеж");
    if (p.status !== "created") throw new HttpError(409, "Платеж уже обработан");
    return applyFinalStatus(p.id, success ? "paid" : "declined");
  }

  /** Переход на бесплатный тариф (альтернативный поток UC-8: интерфейс заранее предупреждает о потере функций). */
  async function downgrade(userId: string) {
    const start = await prisma.plan.findUniqueOrThrow({ where: { code: "start" } });
    await prisma.$transaction([
      prisma.subscription.updateMany({ where: { userId, status: "active" }, data: { status: "canceled" } }),
      prisma.subscription.create({ data: { userId, planId: start.id } }),
    ]);
  }

  /**
   * Фоновая задача (раз в сутки):
   * - FR8-4: напоминание за 3 дня до окончания подписки;
   * - окончание подписки → перевод на «Старт»;
   * - BR-5: через 7 дней после окончания собственные домены отключаются (сайт остается на поддомене).
   */
  async function processSubscriptions(now = new Date()) {
    const soon = new Date(now.getTime() + REMIND_DAYS * 86_400_000);
    const day = new Date(now.getTime() + (REMIND_DAYS - 1) * 86_400_000);
    const reminders = await prisma.subscription.findMany({
      where: { status: "active", expiresAt: { gt: day, lte: soon } },
      include: { user: true, plan: true },
    });
    for (const s of reminders) {
      await notifier.email(
        s.user.email,
        "Подписка SiteBlocks заканчивается",
        `Тариф «${s.plan.name}» действует до ${s.expiresAt?.toLocaleDateString("ru-RU")}. Продлите его в личном кабинете.`,
      );
    }

    const start = await prisma.plan.findUniqueOrThrow({ where: { code: "start" } });
    const expired = await prisma.subscription.findMany({ where: { status: "active", expiresAt: { lte: now } } });
    for (const s of expired) {
      await prisma.$transaction([
        prisma.subscription.update({ where: { id: s.id }, data: { status: "expired" } }),
        prisma.subscription.create({ data: { userId: s.userId, planId: start.id } }),
      ]);
    }

    const graceBorder = new Date(now.getTime() - GRACE_DAYS * 86_400_000);
    const lapsed = await prisma.subscription.findMany({
      where: { status: "expired", expiresAt: { lte: graceBorder }, plan: { customDomain: true } },
      select: { userId: true },
    });
    let disconnected = 0;
    for (const { userId } of lapsed) {
      const plan = await getActivePlan(prisma, userId);
      if (plan.customDomain) continue; // пользователь уже продлил подписку
      const res = await prisma.domain.updateMany({ where: { site: { userId }, dnsStatus: "verified" }, data: { dnsStatus: "failed", sslStatus: "none" } });
      disconnected += res.count;
    }
    return { reminded: reminders.length, expired: expired.length, disconnected };
  }

  return { plans, overview, checkout, payment, syncPayment, syncByProviderPaymentId, confirm, downgrade, processSubscriptions };
}

export type BillingService = ReturnType<typeof createBillingService>;
