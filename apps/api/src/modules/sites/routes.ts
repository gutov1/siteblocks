import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { PageContentSchema, SeoSchema, ThemeSchema } from "@siteblocks/blocks";
import type { SitesService } from "./service.js";

const SiteName = z.string().trim().min(1, "Введите название сайта").max(100);
const Uuid = z.uuid("Некорректный идентификатор");

const SiteParams = z.object({ siteId: Uuid });
const PageParams = z.object({ siteId: Uuid, pageId: Uuid });

/** Все маршруты сайтов требуют авторизации: preHandler authenticate проверяет cookie сессии. */
export async function sitesRoutes(app: FastifyInstance, opts: { sites: SitesService }) {
  const { sites } = opts;
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (req) => ({ sites: await sites.list(req.user.sub) }));

  app.post("/", async (req, reply) => {
    const body = z.object({ name: SiteName, templateId: Uuid.nullish() }).parse(req.body);
    return reply.code(201).send({ site: await sites.create(req.user.sub, body) });
  });

  app.get("/:siteId", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    return { site: await sites.get(req.user.sub, siteId) };
  });

  app.patch("/:siteId", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    const body = z
      .object({
        name: SiteName.optional(),
        theme: ThemeSchema.optional(),
        notifications: z
          .object({
            email: z.union([z.email("Некорректный e-mail"), z.literal("")]).optional(),
            telegramChatId: z.string().regex(/^-?\d{1,20}$/, "ID чата Telegram — число").or(z.literal("")).optional(),
          })
          .optional(),
        payments: z
          .object({
            mode: z.enum(["platform", "yookassa", "yoomoney", "mock"]).optional(),
            yookassa: z
              .object({
                shopId: z.string().trim().max(64).optional(),
                secretKey: z.string().trim().max(256).optional(),
                sendReceipt: z.boolean().optional(),
              })
              .optional(),
            yoomoney: z
              .object({
                wallet: z
                  .string()
                  .trim()
                  .regex(/^\d{11,20}$/, "Номер кошелька ЮMoney состоит из 11–20 цифр (например, 410011234567890)")
                  .or(z.literal(""))
                  .optional(),
                notificationSecret: z.string().trim().max(256).optional(),
              })
              .optional(),
          })
          .optional(),
      })
      .parse(req.body);
    return { site: await sites.update(req.user.sub, siteId, body) };
  });

  app.post("/:siteId/payments/test", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    const body = z
      .object({
        shopId: z.string().trim().max(64).optional(),
        secretKey: z.string().trim().max(256).optional(),
        usePlatform: z.boolean().optional(),
      })
      .parse(req.body ?? {});
    return sites.testYooKassa(req.user.sub, siteId, body);
  });

  app.delete("/:siteId", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    await sites.remove(req.user.sub, siteId);
    return { ok: true };
  });

  // ---------------------------------------------------------------- страницы
  app.post("/:siteId/pages", async (req, reply) => {
    const { siteId } = SiteParams.parse(req.params);
    const body = z.object({ title: z.string().trim().min(1, "Введите название страницы").max(255), slug: z.string().optional() }).parse(req.body);
    return reply.code(201).send({ page: await sites.addPage(req.user.sub, siteId, body) });
  });

  app.put("/:siteId/pages/order", async (req) => {
    const { siteId } = SiteParams.parse(req.params);
    const { ids } = z.object({ ids: z.array(Uuid).min(1) }).parse(req.body);
    await sites.reorderPages(req.user.sub, siteId, ids);
    return { ok: true };
  });

  /** FR3-4: автосохранение. Содержимое проверяется по JSON-схеме блоков перед записью в базу. */
  app.put("/:siteId/pages/:pageId/content", { bodyLimit: 1024 * 1024 }, async (req) => {
    const { siteId, pageId } = PageParams.parse(req.params);
    const { content } = z.object({ content: PageContentSchema }).parse(req.body);
    return { page: await sites.saveContent(req.user.sub, siteId, pageId, content) };
  });

  app.patch("/:siteId/pages/:pageId", async (req) => {
    const { siteId, pageId } = PageParams.parse(req.params);
    const body = z
      .object({ title: z.string().trim().min(1).max(255).optional(), slug: z.string().optional(), seo: SeoSchema.optional() })
      .parse(req.body);
    await sites.updatePage(req.user.sub, siteId, pageId, body);
    return { ok: true };
  });

  app.delete("/:siteId/pages/:pageId", async (req) => {
    const { siteId, pageId } = PageParams.parse(req.params);
    await sites.removePage(req.user.sub, siteId, pageId);
    return { ok: true };
  });
}
