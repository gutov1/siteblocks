import type { Plan, PrismaClient } from "@prisma/client";
import { HttpError } from "./errors.js";

/** Тарифная сетка (ЛР2, таблица 2; бизнес-правила BR-1–BR-3). */
export const DEFAULT_PLANS = [
  { code: "start", name: "Старт", priceMonth: 0, maxSites: 50, customDomain: false, exportAllowed: false },
  { code: "business", name: "Бизнес", priceMonth: 590, maxSites: 100, customDomain: true, exportAllowed: false },
  { code: "pro", name: "Про", priceMonth: 1290, maxSites: null, customDomain: true, exportAllowed: true },
] as const;

export type PlanCode = (typeof DEFAULT_PLANS)[number]["code"];

export async function ensureDefaultPlans(prisma: PrismaClient): Promise<void> {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({ where: { code: plan.code }, update: { ...plan }, create: { ...plan } });
  }
}

/** Действующий тариф пользователя (последняя активная подписка). */
export async function getActivePlan(prisma: PrismaClient, userId: string): Promise<Plan> {
  const sub = await prisma.subscription.findFirst({
    where: { userId, status: "active" },
    include: { plan: true },
    orderBy: { startedAt: "desc" },
  });
  if (!sub) throw new HttpError(500, "У пользователя нет активного тарифа");
  return sub.plan;
}
