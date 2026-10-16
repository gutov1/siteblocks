import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { TemplateContent } from "../sites/service.js";

/** Каталог шаблонов для UC-2 (FR2-1: фильтрация по отраслям выполняется на клиенте по полю category). */
export async function templatesRoutes(app: FastifyInstance, opts: { prisma: PrismaClient }) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async () => {
    const templates = await opts.prisma.template.findMany({ orderBy: [{ isPremium: "asc" }, { name: "asc" }] });
    return {
      templates: templates.map((t) => {
        const content = t.content as unknown as TemplateContent;
        return {
          id: t.id,
          name: t.name,
          category: t.category,
          isPremium: t.isPremium,
          previewUrl: t.previewUrl,
          pages: content.pages.map((p) => p.title),
          // первая страница нужна интерфейсу для миниатюры шаблона
          preview: { theme: content.theme ?? null, blocks: content.pages[0]?.content.slice(0, 3) ?? [] },
        };
      }),
    };
  });
}
