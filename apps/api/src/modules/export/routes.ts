import { createReadStream } from "node:fs";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { ExportService } from "./service.js";

export async function exportRoutes(app: FastifyInstance, opts: { exports: ExportService }) {
  app.addHook("preHandler", app.authenticate);

  app.post("/sites/:siteId/export", async (req, reply) => {
    const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
    const job = await opts.exports.exportSite(req.user.sub, siteId);
    return reply.code(201).send({ job });
  });

  app.get("/exports/:jobId/download", async (req, reply) => {
    const { jobId } = z.object({ jobId: z.uuid() }).parse(req.params);
    const { file, name } = await opts.exports.getArchive(req.user.sub, jobId);
    return reply
      .type("application/zip")
      .header("Content-Disposition", `attachment; filename="${name}"`)
      .send(createReadStream(file));
  });
}
