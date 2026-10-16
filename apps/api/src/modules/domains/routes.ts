import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { DomainsService } from "./service.js";

export async function domainsRoutes(app: FastifyInstance, opts: { domains: DomainsService }) {
  const { domains } = opts;

  /**
   * Служебный маршрут для веб-сервера Caddy: перед выпуском сертификата для домена Caddy спрашивает,
   * обслуживает ли платформа этот домен. Без проверки авторизации — он вызывается самим сервером.
   */
  app.get("/internal/caddy-ask", async (req, reply) => {
    const { domain } = z.object({ domain: z.string().max(253) }).parse(req.query);
    return (await domains.isServedDomain(domain.toLowerCase())) ? { ok: true } : reply.code(404).send({ ok: false });
  });

  await app.register(async (secured) => {
    secured.addHook("preHandler", app.authenticate);

    secured.get("/sites/:siteId/domains", async (req) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      return { domains: await domains.list(req.user.sub, siteId) };
    });

    secured.post("/sites/:siteId/domains", async (req, reply) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      const { hostname } = z.object({ hostname: z.string().min(3).max(253) }).parse(req.body);
      return reply.code(201).send({ domain: await domains.add(req.user.sub, siteId, hostname) });
    });

    secured.post("/domains/:domainId/check", async (req) => {
      const { domainId } = z.object({ domainId: z.uuid() }).parse(req.params);
      return domains.check(req.user.sub, domainId);
    });

    secured.delete("/domains/:domainId", async (req) => {
      const { domainId } = z.object({ domainId: z.uuid() }).parse(req.params);
      await domains.remove(req.user.sub, domainId);
      return { ok: true };
    });
  });
}
