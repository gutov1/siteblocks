import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { PublishService } from "./service.js";

const SiteParams = z.object({ siteId: z.uuid() });

export async function publishRoutes(app: FastifyInstance, opts: { publish: PublishService }) {
  const { publish } = opts;
  app.addHook("preHandler", app.authenticate);

  app.post("/:siteId/publish", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    const { force } = z.object({ force: z.boolean().default(false) }).parse(req.body ?? {});
    return publish.publish(req.user.sub, siteId, force);
  });

  app.post("/:siteId/unpublish", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    await publish.unpublish(req.user.sub, siteId);
    return { ok: true };
  });

  app.get("/:siteId/versions", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    return { versions: await publish.listVersions(req.user.sub, siteId) };
  });

  app.post("/:siteId/versions/:versionId/restore", async (req) => {
    const { siteId, versionId } = z.object({ siteId: z.uuid(), versionId: z.uuid() }).parse(req.params);
    await publish.restore(req.user.sub, siteId, versionId);
    return { ok: true };
  });
}
