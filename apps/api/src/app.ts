import Fastify, { type FastifyServerOptions } from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { ZodError } from "zod";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "./env.js";
import { HttpError } from "./lib/errors.js";
import { createNotifier, type Notifier } from "./lib/notify.js";
import { createYooKassaClient, type YooKassaClient } from "./lib/payments.js";
import { Storage, TEMPLATE_ASSETS_DIR } from "./lib/storage.js";
import authPlugin from "./plugins/auth.js";
import siteHosting from "./plugins/site-hosting.js";
import { authRoutes } from "./modules/auth/routes.js";
import { createAuthService } from "./modules/auth/service.js";
import { billingRoutes } from "./modules/billing/routes.js";
import { createBillingService, defaultBillingProvider, type PaymentProvider } from "./modules/billing/service.js";
import { domainsRoutes } from "./modules/domains/routes.js";
import { createDomainsService, systemTxtResolver, type TxtResolver } from "./modules/domains/service.js";
import { exportRoutes } from "./modules/export/routes.js";
import { createExportService } from "./modules/export/service.js";
import { formsRoutes } from "./modules/forms/routes.js";
import { createFormsService } from "./modules/forms/service.js";
import { publishRoutes } from "./modules/publish/routes.js";
import { createPublishService } from "./modules/publish/service.js";
import { sitesRoutes } from "./modules/sites/routes.js";
import { createSitesService } from "./modules/sites/service.js";
import { templatesRoutes } from "./modules/templates/routes.js";
import { MAX_UPLOAD_BYTES, uploadsRoutes } from "./modules/uploads/routes.js";
import { webhooksRoutes } from "./modules/webhooks/routes.js";

/**
 * Внешние зависимости передаются в приложение параметрами (внедрение зависимостей):
 * в тестах вместо настоящего DNS, почты и платежного сервиса подставляются заглушки.
 */
export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  logger?: FastifyServerOptions["logger"];
  resolveTxt?: TxtResolver;
  notifier?: Notifier;
  paymentProvider?: PaymentProvider;
  yookassaClient?: YooKassaClient;
}

export async function buildApp({ env, prisma, logger = false, ...overrides }: AppDeps) {
  const app = Fastify({ logger, trustProxy: true });
  const storage = new Storage(env.STORAGE_DIR);
  await storage.ensure();
  const log = (msg: string) => app.log.info(msg);
  const notifier = overrides.notifier ?? createNotifier({ storageRoot: storage.root, telegramToken: env.TELEGRAM_BOT_TOKEN, log });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".") || "_";
        fields[key] ??= issue.message; // по каждому полю показываем первую ошибку
      }
      return reply.code(400).send({ error: "Ошибка в данных запроса", fields });
    }
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message, ...(error.code ? { code: error.code } : {}) });
    }
    request.log.error(error);
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: status === 500 ? "Внутренняя ошибка сервера" : String(error) });
  });

  await app.register(authPlugin, { secret: env.JWT_SECRET });
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  // хостинг опубликованных сайтов по заголовку Host — регистрируется до маршрутов API
  await app.register(siteHosting, { prisma, env, storage });
  // встроенные изображения шаблонов (например, /uploads/templates/kbr/...)
  await app.register(fastifyStatic, {
    root: TEMPLATE_ASSETS_DIR,
    prefix: "/uploads/templates/",
    decorateReply: false,
    maxAge: "30d",
    immutable: true,
    index: false,
  });
  // загруженные изображения: имена файлов случайные и не меняются, поэтому кэшируем надолго
  await app.register(fastifyStatic, {
    root: storage.uploadsDir,
    prefix: "/uploads/",
    decorateReply: false,
    maxAge: "30d",
    immutable: true,
    index: false,
  });

  app.get("/api/health", async () => ({ status: "ok" }));

  // ------------------------------------------------------------------ сервисы (бизнес-логика)
  const yookassa = overrides.yookassaClient ?? createYooKassaClient();
  const sites = createSitesService(prisma, env, yookassa);
  const publish = createPublishService({ prisma, env, storage, sites });
  const domains = createDomainsService({
    prisma,
    env,
    sites,
    resolveTxt: overrides.resolveTxt ?? systemTxtResolver(),
    onChange: () => app.invalidateSiteHosts(),
  });
  const billingProvider = overrides.paymentProvider ?? defaultBillingProvider(env, yookassa);
  const billing = createBillingService({
    prisma,
    provider: billingProvider,
    notifier,
    mockPayments: billingProvider.mode === "mock",
    publicWebUrl: env.PUBLIC_WEB_URL,
  });
  const forms = createFormsService({ prisma, sites, notifier, env, yookassa, log });

  // ------------------------------------------------------------------ маршруты (HTTP-интерфейс)
  await app.register(authRoutes, { prefix: "/api/auth", auth: createAuthService(prisma), secureCookies: env.NODE_ENV === "production" });
  await app.register(sitesRoutes, { prefix: "/api/sites", sites });
  await app.register(templatesRoutes, { prefix: "/api/templates", prisma });
  await app.register(uploadsRoutes, { prefix: "/api/uploads", storage });
  await app.register(publishRoutes, { prefix: "/api/sites", publish });
  await app.register(exportRoutes, { prefix: "/api", exports: createExportService({ prisma, env, storage, publish }) });
  await app.register(domainsRoutes, { prefix: "/api", domains });
  await app.register(billingRoutes, { prefix: "/api/billing", billing });
  await app.register(formsRoutes, { prefix: "/api", forms, env });
  await app.register(webhooksRoutes, { prefix: "/api/webhooks", billing, forms });

  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  // сервисы доступны серверу (фоновые задачи) и тестам как app.services
  app.decorate("services", { sites, publish, domains, billing, forms, storage });
  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    services: {
      sites: ReturnType<typeof createSitesService>;
      publish: ReturnType<typeof createPublishService>;
      domains: ReturnType<typeof createDomainsService>;
      billing: ReturnType<typeof createBillingService>;
      forms: ReturnType<typeof createFormsService>;
      storage: Storage;
    };
  }
}
