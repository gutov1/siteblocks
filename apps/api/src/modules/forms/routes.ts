import { z } from "zod";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { FormsService } from "./service.js";

const Filter = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  form: z.string().max(64).optional(),
});

/** Формы опубликованных сайтов отправляют заявки с других адресов, поэтому маршрут открыт для CORS. */
function cors(reply: FastifyReply) {
  reply.header("Access-Control-Allow-Origin", "*").header("Access-Control-Allow-Methods", "POST, OPTIONS").header("Access-Control-Allow-Headers", "Content-Type");
}

const THANKS = (ok: boolean, text: string) =>
  `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${ok ? "Заявка отправлена" : "Ошибка"}</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0"><div style="text-align:center;max-width:420px;padding:16px"><h1>${ok ? "Спасибо!" : "Не удалось отправить"}</h1><p>${text}</p><p><a href="javascript:history.back()">Вернуться на сайт</a></p></div></body></html>`;

export async function formsRoutes(app: FastifyInstance, opts: { forms: FormsService }) {
  const { forms } = opts;

  // обычная HTML-форма без JavaScript отправляет application/x-www-form-urlencoded
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });

  app.options("/public/forms/:siteId", async (_req, reply) => {
    cors(reply);
    return reply.code(204).send();
  });

  app.post("/public/forms/:siteId", { bodyLimit: 64 * 1024 }, async (req, reply) => {
    cors(reply);
    const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const wantsHtml = !String(req.headers["content-type"] ?? "").includes("application/json");
    try {
      await forms.submit(siteId, body, req.ip);
      return wantsHtml ? reply.type("text/html; charset=utf-8").send(THANKS(true, "Заявка отправлена, мы скоро свяжемся с вами.")) : { ok: true };
    } catch (error) {
      if (wantsHtml && error instanceof Error) {
        return reply.code(400).type("text/html; charset=utf-8").send(THANKS(false, error.message));
      }
      throw error;
    }
  });

  await app.register(async (secured) => {
    secured.addHook("preHandler", app.authenticate);

    secured.get("/sites/:siteId/submissions", async (req) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      return { submissions: await forms.list(req.user.sub, siteId, Filter.parse(req.query)) };
    });

    secured.get("/sites/:siteId/submissions.csv", async (req, reply) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      const csv = await forms.csv(req.user.sub, siteId, Filter.parse(req.query));
      return reply.type("text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="zayavki.csv"').send(csv);
    });
  });
}
