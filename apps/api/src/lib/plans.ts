import type { PrismaClient } from "@prisma/client";

/** Тарифная сетка (ЛР2, таблица 2; бизнес-правила BR-1–BR-3). */
export const DEFAULT_PLANS = [
  { code: "start", name: "Старт", priceMonth: 0, maxSites: 1, customDomain: false, exportAllowed: false },
  { code: "business", name: "Бизнес", priceMonth: 590, maxSites: 5, customDomain: true, exportAllowed: false },
  { code: "pro", name: "Про", priceMonth: 1290, maxSites: null, customDomain: true, exportAllowed: true },
] as const;

export type PlanCode = (typeof DEFAULT_PLANS)[number]["code"];

export async function ensureDefaultPlans(prisma: PrismaClient): Promise<void> {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({ where: { code: plan.code }, update: { ...plan }, create: { ...plan } });
  }
}
