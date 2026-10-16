/**
 * Демо-данные для защиты проекта: аккаунт на тарифе «Про» и опубликованный сайт из шаблона.
 * Запуск: npm run db:demo (после npm run db:seed). Повторный запуск пересоздает демо-сайт.
 */
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/env.js";
import { createPrisma } from "../src/lib/db.js";
import { createAuthService } from "../src/modules/auth/service.js";

const DEMO_EMAIL = "demo@siteblocks.test";
const DEMO_PASSWORD = "demo2026pass";

const env = loadEnv();
const prisma = createPrisma(env.DATABASE_URL);
const app = await buildApp({ env, prisma });
const { sites, publish } = app.services;

let user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
if (!user) {
  const created = await createAuthService(prisma).register({ email: DEMO_EMAIL, password: DEMO_PASSWORD, name: "Ольга" });
  user = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
}

// тариф «Про»
const pro = await prisma.plan.findUniqueOrThrow({ where: { code: "pro" } });
await prisma.subscription.updateMany({ where: { userId: user.id, status: "active" }, data: { status: "canceled" } });
await prisma.subscription.create({
  data: { userId: user.id, planId: pro.id, expiresAt: new Date(Date.now() + 365 * 86_400_000) },
});

// сайт из шаблона «Салон красоты»
await prisma.site.deleteMany({ where: { userId: user.id } });
const template = await prisma.template.findFirstOrThrow({ where: { name: "Салон красоты" } });
const site = await sites.create(user.id, { name: "Салон красоты «Лотос»", templateId: template.id });
const result = await publish.publish(user.id, site.id, true);

console.log(`Демо-аккаунт: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
console.log(`Опубликованный сайт: ${result.url ?? "не опубликован"}`);
await app.close();
