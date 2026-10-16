import { buildApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createPrisma } from "./lib/db.js";
import { startJobs } from "./lib/jobs.js";

const env = loadEnv();
const prisma = createPrisma(env.DATABASE_URL);
const app = await buildApp({ env, prisma, logger: env.NODE_ENV !== "test" });

try {
  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  // фоновые задачи: проверка DNS (каждый час), продление SSL, подписки и очистка данных (раз в сутки)
  const stopJobs = startJobs({
    prisma,
    storage: app.services.storage,
    domains: app.services.domains,
    billing: app.services.billing,
    log: (msg) => app.log.info(msg),
  });
  process.on("SIGTERM", () => {
    stopJobs();
    void app.close();
  });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
