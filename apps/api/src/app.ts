import Fastify, { type FastifyServerOptions } from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { ZodError } from "zod";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "./env.js";
import authPlugin from "./plugins/auth.js";
import { authRoutes } from "./modules/auth/routes.js";
import { createAuthService } from "./modules/auth/service.js";
import { HttpError } from "./lib/errors.js";
import { sitesRoutes } from "./modules/sites/routes.js";
import { createSitesService } from "./modules/sites/service.js";
import { templatesRoutes } from "./modules/templates/routes.js";
import { uploadsRoutes, MAX_UPLOAD_BYTES } from "./modules/uploads/routes.js";
import { publishRoutes } from "./modules/publish/routes.js";
import { createPublishService } from "./modules/publish/service.js";
import siteHosting from "./plugins/site-hosting.js";
import { Storage } from "./lib/storage.js";

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  logger?: FastifyServerOptions["logger"];
}

export async function buildApp({ env, prisma, logger = false }: AppDeps) {
  const app = Fastify({ logger, trustProxy: true });
  const storage = new Storage(env.STORAGE_DIR);
  await storage.ensure();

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

  await app.register(authRoutes, {
    prefix: "/api/auth",
    auth: createAuthService(prisma),
    secureCookies: env.NODE_ENV === "production",
  });

  const sites = createSitesService(prisma);
  await app.register(sitesRoutes, { prefix: "/api/sites", sites });
  await app.register(templatesRoutes, { prefix: "/api/templates", prisma });
  await app.register(uploadsRoutes, { prefix: "/api/uploads", storage });
  const publish = createPublishService({ prisma, env, storage, sites });
  await app.register(publishRoutes, { prefix: "/api/sites", publish });

  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  return app;
}
