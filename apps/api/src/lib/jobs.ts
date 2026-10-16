import { rm } from "node:fs/promises";
import type { PrismaClient } from "@prisma/client";
import type { BillingService } from "../modules/billing/service.js";
import type { DomainsService } from "../modules/domains/service.js";
import { EXPORT_TTL_DAYS } from "../modules/export/service.js";
import { SUBMISSION_TTL_DAYS } from "../modules/forms/service.js";
import type { Storage } from "./storage.js";

/** USE-5: удаленные сайты хранятся в корзине 30 дней. */
const TRASH_DAYS = 30;

const ago = (days: number) => new Date(Date.now() - days * 86_400_000);

/** Очистка данных по срокам хранения (ТЗ п. 2.5.4, BR-9, FR9-4, USE-5). */
export async function retention(prisma: PrismaClient, storage: Storage) {
  const trashed = await prisma.site.findMany({ where: { status: "deleted", deletedAt: { lt: ago(TRASH_DAYS) } }, select: { id: true } });
  for (const s of trashed) {
    await rm(storage.siteDir(s.id), { recursive: true, force: true });
    await prisma.site.delete({ where: { id: s.id } });
  }
  const submissions = await prisma.formSubmission.deleteMany({ where: { createdAt: { lt: ago(SUBMISSION_TTL_DAYS) } } });
  const oldExports = await prisma.exportJob.findMany({ where: { createdAt: { lt: ago(EXPORT_TTL_DAYS) } }, select: { id: true } });
  for (const j of oldExports) await rm(storage.exportPath(j.id), { force: true });
  await prisma.exportJob.deleteMany({ where: { id: { in: oldExports.map((j) => j.id) } } });
  return { sites: trashed.length, submissions: submissions.count, exports: oldExports.length };
}

/** Запуск фоновых задач по расписанию (только в работающем сервере, не в тестах). */
export function startJobs(deps: {
  prisma: PrismaClient;
  storage: Storage;
  domains: DomainsService;
  billing: BillingService;
  log: (msg: string) => void;
}) {
  const safe = (name: string, fn: () => Promise<unknown>) => () =>
    fn()
      .then((r) => deps.log(`Фоновая задача «${name}»: ${JSON.stringify(r)}`))
      .catch((e) => deps.log(`Фоновая задача «${name}» завершилась ошибкой: ${e}`));

  const hourly = safe("проверка DNS", () => deps.domains.recheckPending());
  const daily = safe("ежедневное обслуживание", async () => ({
    ssl: await deps.domains.renewCertificates(),
    subscriptions: await deps.billing.processSubscriptions(),
    retention: await retention(deps.prisma, deps.storage),
  }));
  const timers = [setInterval(hourly, 3_600_000), setInterval(daily, 86_400_000)];
  setTimeout(daily, 10_000).unref();
  for (const t of timers) t.unref();
  return () => timers.forEach(clearInterval);
}
