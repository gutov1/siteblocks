import { buildApp } from "../src/app.js";
import { loadEnv, type Env } from "../src/env.js";
import { createPrisma } from "../src/lib/db.js";
import { ensureDefaultPlans } from "../src/lib/plans.js";
import { createMemoryNotifier } from "../src/lib/notify.js";
import type { YooKassaClient } from "../src/lib/payments.js";

/** DNS-записи для тестов: имя → значения TXT */
export const fakeDns = new Map<string, string[]>();

export async function createTestApp(opts?: { env?: Partial<Env>; yookassaClient?: YooKassaClient }) {
  const env: Env = {
    ...loadEnv(),
    // Тесты изолированы от локального .env и по умолчанию не ходят в реальный API ЮKassa
    PAYMENTS_MODE: "mock",
    YOOKASSA_SHOP_ID: undefined,
    YOOKASSA_SECRET_KEY: undefined,
    ...(opts?.env ?? {}),
  };
  const prisma = createPrisma(env.DATABASE_URL);
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "users", "sites", "templates", "plans", "domains", "form_submissions", "payments", "subscriptions" RESTART IDENTITY CASCADE',
  );
  await ensureDefaultPlans(prisma);
  const { notifier, sent } = createMemoryNotifier();
  fakeDns.clear();
  const app = await buildApp({
    env,
    prisma,
    notifier,
    yookassaClient: opts?.yookassaClient,
    resolveTxt: async (name) => {
      const v = fakeDns.get(name);
      if (!v) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
      return v.map((x) => [x]);
    },
  });
  return { app, prisma, sent };
}

/** Достает cookie сессии из ответа, чтобы передать ее в следующий запрос. */
export function sessionCookie(response: { cookies: { name: string; value: string }[] }): string {
  const c = response.cookies.find((x) => x.name === "sb_session");
  if (!c) throw new Error("В ответе нет cookie сессии");
  return `sb_session=${c.value}`;
}
