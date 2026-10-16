import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { HtmlValidate } from "html-validate";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { Env } from "../../env.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { getActivePlan } from "../../lib/plans.js";
import type { Storage } from "../../lib/storage.js";
import type { PublishService } from "../publish/service.js";
import { siteBaseUrl } from "../publish/service.js";
import { buildSite } from "../publish/site-builder.js";

/** FR9-4: ссылка на архив действует 7 дней. */
export const EXPORT_TTL_DAYS = 7;

/**
 * Проверка HTML по стандарту (FR9-2). Используется html-validate — валидатор, работающий
 * без обращения к внешним сервисам. Правила оформления кода (стиль кавычек, атрибут style),
 * не влияющие на корректность документа, отключены.
 */
const validator = new HtmlValidate({
  extends: ["html-validate:standard"],
  rules: {
    "no-inline-style": "off",
    "attribute-boolean-style": "off",
    "void-style": "off",
    "no-trailing-whitespace": "off",
    "long-title": "off",
  },
});

export interface ValidationReport {
  validator: string;
  errors: number;
  warnings: number;
  pages: { page: string; errors: number; warnings: number; messages: { line: number; message: string; rule: string }[] }[];
}

export async function validateHtml(files: Map<string, string>): Promise<ValidationReport> {
  const pages: ValidationReport["pages"] = [];
  for (const [file, content] of files) {
    if (!file.endsWith(".html")) continue;
    const report = await validator.validateString(content, file);
    const messages = report.results.flatMap((r) =>
      r.messages.map((m) => ({ line: m.line, message: m.message, rule: m.ruleId, severity: m.severity })),
    );
    pages.push({
      page: file,
      errors: messages.filter((m) => m.severity === 2).length,
      warnings: messages.filter((m) => m.severity === 1).length,
      messages: messages.map(({ line, message, rule }) => ({ line, message, rule })),
    });
  }
  return {
    validator: "html-validate (правила стандарта HTML5)",
    errors: pages.reduce((s, p) => s + p.errors, 0),
    warnings: pages.reduce((s, p) => s + p.warnings, 0),
    pages,
  };
}

const README = (name: string, report: ValidationReport) => `Сайт «${name}», экспортированный из SiteBlocks
==================================================

Содержимое архива:
  index.html и папки страниц — HTML-страницы сайта
  styles.css                 — стили сайта
  images/                    — изображения
  sitemap.xml, robots.txt    — файлы для поисковых систем
  validation-report.json     — отчет проверки кода (ошибок: ${report.errors}, предупреждений: ${report.warnings})

Как разместить:
  загрузите все файлы в корневую папку сайта на любом хостинге (Apache, Nginx и т.п.).
  Серверная обработка не требуется. Ссылки между страницами рассчитаны на размещение
  в корне домена.

Формы заявок продолжают отправлять данные в SiteBlocks, и заявки видны в личном кабинете.
Это единственное обращение сайта к платформе; адрес обработчика указан в атрибуте action формы.

Код можно свободно использовать и изменять.
`;

export function createExportService(deps: { prisma: PrismaClient; env: Env; storage: Storage; publish: PublishService }) {
  const { prisma, env, storage, publish } = deps;

  /** UC-9: экспорт сайта в ZIP. BR-3: только тариф «Про». */
  async function exportSite(userId: string, siteId: string) {
    const plan = await getActivePlan(prisma, userId);
    if (!plan.exportAllowed) {
      throw new HttpError(403, "Экспорт кода доступен на тарифе «Про»", "PLAN_REQUIRED");
    }
    const { site, domain, pages } = await publish.buildForExport(userId, siteId);
    const job = await prisma.exportJob.create({ data: { siteId, status: "running" } });

    try {
      const built = buildSite({
        siteId,
        siteName: site.name,
        theme: site.settings.theme,
        pages,
        formEndpoint: publish.formEndpoint,
        baseUrl: siteBaseUrl(env, site.subdomain, domain?.hostname),
        mode: "export",
      });
      const report = await validateHtml(built.files);

      const entries: Record<string, Uint8Array> = {};
      for (const [file, content] of built.files) entries[file] = strToU8(content);
      for (const url of built.uploads) {
        const file = storage.uploadPathFromUrl(url);
        if (!file) continue;
        const data = await readFile(file).catch(() => null);
        if (data) entries[`images/${path.basename(file)}`] = data;
      }
      entries["validation-report.json"] = strToU8(JSON.stringify(report, null, 2));
      entries["README.txt"] = strToU8(README(site.name, report));

      const zip = zipSync(entries, { level: 6 });
      const target = storage.exportPath(job.id);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, zip);

      return await prisma.exportJob.update({
        where: { id: job.id },
        data: {
          status: "ready",
          archiveUrl: `/api/exports/${job.id}/download`,
          validationReport: {
            errors: report.errors,
            warnings: report.warnings,
            pages: report.pages.map(({ page, errors, warnings }) => ({ page, errors, warnings })),
          } as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      await prisma.exportJob.update({ where: { id: job.id }, data: { status: "failed" } });
      throw error;
    }
  }

  /** Скачивание архива владельцем сайта; через 7 дней архив удаляется. */
  async function getArchive(userId: string, jobId: string) {
    const job = await prisma.exportJob.findFirst({
      where: { id: jobId, site: { userId } },
      include: { site: { select: { subdomain: true } } },
    });
    if (!job || job.status !== "ready") throw notFound("Архив");
    const file = storage.exportPath(job.id);
    if (Date.now() - job.createdAt.getTime() > EXPORT_TTL_DAYS * 86_400_000) {
      await rm(file, { force: true });
      throw new HttpError(410, "Срок хранения архива истек — сформируйте экспорт заново");
    }
    const exists = await stat(file).catch(() => null);
    if (!exists) throw notFound("Архив");
    return { file, name: `${job.site.subdomain}.zip` };
  }

  return { exportSite, getArchive };
}

export type ExportService = ReturnType<typeof createExportService>;
