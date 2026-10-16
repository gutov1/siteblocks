import Fastify, { type FastifyServerOptions } from "fastify";
import { ZodError } from "zod";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "./env.js";
import authPlugin from "./plugins/auth.js";
import { authRoutes } from "./modules/auth/routes.js";
import { AuthError, createAuthService } from "./modules/auth/service.js";

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  logger?: FastifyServerOptions["logger"];
}

export async function buildApp({ env, prisma, logger = false }: AppDeps) {
  const app = Fastify({ logger });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".") || "_";
        fields[key] ??= issue.message; // по каждому полю показываем первую ошибку
      }
      return reply.code(400).send({ error: "Ошибка в данных запроса", fields });
    }
    if (error instanceof AuthError) {
      return reply.code(error.status).send({ error: error.message });
    }
    request.log.error(error);
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: status === 500 ? "Внутренняя ошибка сервера" : String(error) });
  });

  await app.register(authPlugin, { secret: env.JWT_SECRET });

  app.get("/api/health", async () => ({ status: "ok" }));

  await app.register(authRoutes, {
    prefix: "/api/auth",
    auth: createAuthService(prisma),
    secureCookies: env.NODE_ENV === "production",
  });

  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  return app;
}
