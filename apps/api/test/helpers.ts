import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/env.js";
import { createPrisma } from "../src/lib/db.js";
import { ensureDefaultPlans } from "../src/lib/plans.js";

export async function createTestApp() {
  const env = loadEnv();
  const prisma = createPrisma(env.DATABASE_URL);
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "users", "sites", "templates", "plans" RESTART IDENTITY CASCADE',
  );
  await ensureDefaultPlans(prisma);
  const app = await buildApp({ env, prisma });
  return { app, prisma };
}

/** Достает cookie сессии из ответа, чтобы передать ее в следующий запрос. */
export function sessionCookie(response: { cookies: { name: string; value: string }[] }): string {
  const c = response.cookies.find((x) => x.name === "sb_session");
  if (!c) throw new Error("В ответе нет cookie сессии");
  return `sb_session=${c.value}`;
}
