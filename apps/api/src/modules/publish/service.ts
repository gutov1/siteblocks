import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { normalizeTheme } from "@siteblocks/blocks";
import type { Env } from "../../env.js";
import { HttpError } from "../../lib/errors.js";
import { getActivePlan } from "../../lib/plans.js";
import type { Storage } from "../../lib/storage.js";
import type { SitesService } from "../sites/service.js";
import { checkSite, type PublishCheck } from "./checks.js";
import { buildSite, type BuildPage } from "./site-builder.js";

/** FR12-1: версии хранятся 30 дней. */
const VERSION_TTL_DAYS = 30;

interface Snapshot {
  theme: unknown;
  pages: BuildPage[];
}

export function siteBaseUrl(env: Env, subdomain: string, customDomain?: string | null): string {
  if (customDomain) return `https://${customDomain}`;
  const port = env.SITES_PORT ? `:${env.SITES_PORT}` : "";
  return `${env.SITES_PROTOCOL}://${subdomain}.${env.SITES_BASE_DOMAIN}${port}`;
}

/** Запись всех файлов во временную папку и атомарная замена: сбой публикации не портит прежнюю версию (REL-2). */
async function writeSiteFiles(targetDir: string, files: Map<string, string>): Promise<void> {
  const tmp = `${targetDir}.tmp-${Date.now()}`;
  const old = `${targetDir}.old-${Date.now()}`;
  try {
    for (const [file, content] of files) {
      const full = path.join(tmp, file);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, content, "utf8");
    }
    await rename(targetDir, old).catch(() => undefined); // предыдущей версии может не быть
    await rename(tmp, targetDir);
    await rm(old, { recursive: true, force: true });
  } catch (error) {
    await rm(tmp, { recursive: true, force: true });
    throw error;
  }
}

export function createPublishService(deps: { prisma: PrismaClient; env: Env; storage: Storage; sites: SitesService }) {
  const { prisma, env, storage, sites } = deps;
  const formEndpoint = `${env.PUBLIC_API_URL}/api/public/forms`;

  async function loadSnapshot(userId: string, siteId: string) {
    const site = await sites.get(userId, siteId);
    const domain = await prisma.domain.findFirst({ where: { siteId, dnsStatus: "verified" } });
    const pages: BuildPage[] = site.pages.map((p) => ({ title: p.title, slug: p.slug, content: p.content, seo: p.seo }));
    return { site, domain, pages };
  }

  /** UC-6: проверка (FR6-1), генерация (FR6-2), сохранение версии (FR6-3), размещение (FR6-4), sitemap (FR6-5). */
  async function publish(userId: string, siteId: string, force: boolean) {
    const { site, domain, pages } = await loadSnapshot(userId, siteId);
    const checks: PublishCheck[] = checkSite(pages);
    const hasErrors = checks.some((c) => c.level === "error");
    if (hasErrors || (checks.length && !force)) return { published: false, checks };

    const baseUrl = siteBaseUrl(env, site.subdomain, domain?.hostname);
    const built = buildSite({
      siteId,
      siteName: site.name,
      theme: site.settings.theme,
      pages,
      formEndpoint,
      baseUrl,
      mode: "publish",
    });
    await writeSiteFiles(storage.siteDir(siteId), built.files);

    const snapshot: Snapshot = { theme: site.settings.theme, pages };
    const version = await prisma.$transaction(async (tx) => {
      const last = await tx.siteVersion.findFirst({ where: { siteId }, orderBy: { number: "desc" } });
      await tx.siteVersion.updateMany({ where: { siteId, isPublished: true }, data: { isPublished: false } });
      const created = await tx.siteVersion.create({
        data: {
          siteId,
          number: (last?.number ?? 0) + 1,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          isPublished: true,
        },
      });
      await tx.site.update({ where: { id: siteId }, data: { status: "published", publishedAt: new Date() } });
      // старые версии удаляются (кроме опубликованной)
      await tx.siteVersion.deleteMany({
        where: { siteId, isPublished: false, createdAt: { lt: new Date(Date.now() - VERSION_TTL_DAYS * 86_400_000) } },
      });
      return created;
    });
    return { published: true, checks, versionNumber: version.number, url: baseUrl };
  }

  async function unpublish(userId: string, siteId: string) {
    await sites.getOwnedSite(userId, siteId);
    await rm(storage.siteDir(siteId), { recursive: true, force: true });
    await prisma.site.update({ where: { id: siteId }, data: { status: "unpublished" } });
  }

  async function listVersions(userId: string, siteId: string) {
    await sites.getOwnedSite(userId, siteId);
    const since = new Date(Date.now() - VERSION_TTL_DAYS * 86_400_000);
    const versions = await prisma.siteVersion.findMany({
      where: { siteId, OR: [{ createdAt: { gte: since } }, { isPublished: true }] },
      orderBy: { number: "desc" },
      select: { id: true, number: true, isPublished: true, createdAt: true },
    });
    return versions;
  }

  /** UC-12: восстановление версии (тариф «Про»). FR12-2: текущее состояние сначала сохраняется как новая версия. */
  async function restore(userId: string, siteId: string, versionId: string) {
    const plan = await getActivePlan(prisma, userId);
    if (plan.code !== "pro") throw new HttpError(403, "Восстановление версий доступно на тарифе «Про»", "PLAN_REQUIRED");
    const { site, pages } = await loadSnapshot(userId, siteId);
    const version = await prisma.siteVersion.findFirst({ where: { id: versionId, siteId } });
    if (!version) throw new HttpError(404, "Версия не найдена");
    const snap = version.snapshot as unknown as Snapshot;

    await prisma.$transaction(async (tx) => {
      const last = await tx.siteVersion.findFirst({ where: { siteId }, orderBy: { number: "desc" } });
      await tx.siteVersion.create({
        data: {
          siteId,
          number: (last?.number ?? 0) + 1,
          snapshot: { theme: site.settings.theme, pages } as unknown as Prisma.InputJsonValue,
          isPublished: false,
        },
      });
      await tx.page.deleteMany({ where: { siteId } });
      for (const [i, p] of snap.pages.entries()) {
        await tx.page.create({
          data: {
            siteId,
            title: p.title,
            slug: p.slug,
            sortOrder: i,
            content: p.content as unknown as Prisma.InputJsonValue,
            seo: (p.seo ?? undefined) as Prisma.InputJsonValue | undefined,
          },
        });
      }
      const settings = { ...((await tx.site.findUniqueOrThrow({ where: { id: siteId } })).settings as object), theme: normalizeTheme(snap.theme) };
      await tx.site.update({ where: { id: siteId }, data: { settings: settings as unknown as Prisma.InputJsonValue } });
    });
  }

  return { publish, unpublish, listVersions, restore, buildForExport: loadSnapshot, formEndpoint };
}

export type PublishService = ReturnType<typeof createPublishService>;
