import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { DEFAULT_THEME, createBlock, normalizeTheme, type Block, type SiteTheme } from "@siteblocks/blocks";
import type { Env } from "../../env.js";
import { HttpError, notFound } from "../../lib/errors.js";
import {
  formatYooKassaMethodsList,
  mergeSitePayments,
  resolveSitePaymentConfig,
  toPublicSitePayments,
  type SitePaymentsUpdateInput,
  type StoredSitePayments,
  type YooKassaClient,
} from "../../lib/payments.js";
import { getActivePlan } from "../../lib/plans.js";
import { isValidPageSlug, isValidSubdomain, slugify } from "../../lib/slug.js";

/** Содержимое шаблона (templates.content): тема и набор страниц с блоками. */
export interface TemplateContent {
  theme?: Partial<SiteTheme>;
  pages: { title: string; slug: string; content: Block[]; seo?: Record<string, string> }[];
}

export interface SiteSettings {
  theme: SiteTheme;
  /** куда присылать уведомления о заявках (FR10-3) */
  notifications?: { email?: string; telegramChatId?: string };
  /** настройки приема онлайн-оплаты (ЮKassa / ЮMoney / тестовый режим) */
  payments?: StoredSitePayments;
}

export const HOME_SLUG = "index";

/** Блоки новой пустой страницы. */
function blankPage(): Block[] {
  return [createBlock("header"), createBlock("hero"), createBlock("footer")];
}

/** Повторно генерирует id блоков, чтобы сайты из одного шаблона не делили идентификаторы. */
function freshIds(blocks: Block[]): Block[] {
  return blocks.map((b) => ({ ...b, id: globalThis.crypto.randomUUID() }));
}

export function createSitesService(prisma: PrismaClient, env: Env, yookassa: YooKassaClient) {
  /** SEC-3: пользователь имеет доступ только к своим сайтам. Чужой сайт выглядит как несуществующий. */
  async function getOwnedSite(userId: string, siteId: string) {
    const site = await prisma.site.findFirst({ where: { id: siteId, userId, status: { not: "deleted" } } });
    if (!site) throw notFound("Сайт");
    return site;
  }

  async function uniqueSubdomain(name: string): Promise<string> {
    let base = slugify(name, 40);
    if (base.length < 3) base = `site-${base || randomBytes(2).toString("hex")}`.replace(/-$/, "");
    if (!isValidSubdomain(base)) base = `${base}-site`;
    for (let i = 0; i < 20; i++) {
      const candidate = i === 0 ? base : `${base}-${i + 1}`;
      const taken = await prisma.site.findUnique({ where: { subdomain: candidate } });
      if (!taken) return candidate;
    }
    return `${base}-${randomBytes(3).toString("hex")}`;
  }

  async function list(userId: string) {
    const sites = await prisma.site.findMany({
      where: { userId, status: { not: "deleted" } },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { pages: true } }, template: { select: { name: true } } },
    });
    return sites.map((s) => ({
      id: s.id,
      name: s.name,
      subdomain: s.subdomain,
      status: s.status,
      pagesCount: s._count.pages,
      templateName: s.template?.name ?? null,
      publishedAt: s.publishedAt,
      updatedAt: s.updatedAt,
    }));
  }

  /** UC-2: создание сайта из шаблона или пустого сайта. BR-1: число сайтов ограничено тарифом. */
  async function create(userId: string, input: { name: string; templateId?: string | null }) {
    const plan = await getActivePlan(prisma, userId);
    if (plan.maxSites !== null) {
      const count = await prisma.site.count({ where: { userId, status: { not: "deleted" } } });
      if (count >= plan.maxSites) {
        throw new HttpError(
          403,
          `На тарифе «${plan.name}» можно создать не более ${plan.maxSites} сайт(ов). Перейдите на старший тариф`,
          "SITE_LIMIT",
        );
      }
    }

    let content: TemplateContent = { pages: [{ title: "Главная", slug: HOME_SLUG, content: blankPage() }] };
    let templateId: string | null = null;
    if (input.templateId) {
      const template = await prisma.template.findUnique({ where: { id: input.templateId } });
      if (!template) throw notFound("Шаблон");
      if (template.isPremium && plan.code === "start") {
        throw new HttpError(403, "Этот шаблон доступен на платных тарифах", "PREMIUM_TEMPLATE");
      }
      content = template.content as unknown as TemplateContent;
      templateId = template.id;
    }

    const settings: SiteSettings = { theme: normalizeTheme({ ...DEFAULT_THEME, ...content.theme }) };
    const site = await prisma.site.create({
      data: {
        userId,
        templateId,
        name: input.name.trim(),
        subdomain: await uniqueSubdomain(input.name),
        settings: settings as unknown as Prisma.InputJsonValue,
        pages: {
          create: content.pages.map((p, i) => ({
            title: p.title,
            slug: p.slug,
            sortOrder: i,
            content: freshIds(p.content) as unknown as Prisma.InputJsonValue,
            seo: (p.seo ?? undefined) as Prisma.InputJsonValue | undefined,
          })),
        },
      },
    });
    return get(userId, site.id);
  }

  async function get(userId: string, siteId: string) {
    const site = await getOwnedSite(userId, siteId);
    const pages = await prisma.page.findMany({ where: { siteId }, orderBy: { sortOrder: "asc" } });
    const settings = (site.settings ?? {}) as Partial<SiteSettings>;
    return {
      id: site.id,
      name: site.name,
      subdomain: site.subdomain,
      status: site.status,
      publishedAt: site.publishedAt,
      updatedAt: site.updatedAt,
      settings: {
        theme: normalizeTheme(settings.theme),
        notifications: settings.notifications ?? {},
        payments: toPublicSitePayments(settings.payments, env),
      },
      pages: pages.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        sortOrder: p.sortOrder,
        content: p.content as unknown as Block[],
        seo: (p.seo ?? {}) as Record<string, string>,
        updatedAt: p.updatedAt,
      })),
    };
  }

  async function update(
    userId: string,
    siteId: string,
    input: { name?: string; theme?: SiteTheme; notifications?: SiteSettings["notifications"]; payments?: SitePaymentsUpdateInput },
  ) {
    const site = await getOwnedSite(userId, siteId);
    const currentSettings = (site.settings ?? {}) as Partial<SiteSettings>;
    const settings: Record<string, unknown> = {
      ...currentSettings,
      ...(input.theme ? { theme: input.theme } : {}),
      ...(input.notifications ? { notifications: input.notifications } : {}),
      ...(input.payments ? { payments: mergeSitePayments(currentSettings.payments, input.payments, env.JWT_SECRET) } : {}),
    };
    const updated = await prisma.site.update({
      where: { id: siteId },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        settings: settings as Prisma.InputJsonValue,
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      updatedAt: updated.updatedAt,
      payments: toPublicSitePayments(settings["payments"] as StoredSitePayments | undefined, env),
    };
  }

  /** Проверяет подключение к API ЮKassa (GET /v3/me) с переданными или сохранёнными ключами. */
  async function testYooKassa(
    userId: string,
    siteId: string,
    input: { shopId?: string; secretKey?: string; usePlatform?: boolean } = {},
  ) {
    const site = await getOwnedSite(userId, siteId);
    const currentSettings = (site.settings ?? {}) as Partial<SiteSettings>;
    let shopId = input.shopId?.trim() || "";
    let secretKey = input.secretKey?.trim() || "";

    if (input.usePlatform) {
      shopId = env.YOOKASSA_SHOP_ID ?? "";
      secretKey = env.YOOKASSA_SECRET_KEY ?? "";
    } else if (!shopId || !secretKey) {
      const saved = resolveSitePaymentConfig(
        { ...(currentSettings.payments ?? { mode: "yookassa" }), mode: "yookassa" },
        env,
      );
      if (saved.provider === "yookassa") {
        if (!shopId) shopId = saved.shopId;
        if (!secretKey) secretKey = saved.secretKey;
      }
    }

    if (!shopId || !secretKey) {
      throw new HttpError(400, "Укажите Shop ID и Секретный ключ ЮKassa для проверки");
    }

    const me = await yookassa.getMe({ shopId, secretKey });
    return {
      ok: true,
      accountId: me.account_id,
      test: Boolean(me.test),
      status: me.status,
      fiscalizationEnabled: Boolean(me.fiscalization_enabled),
      paymentMethods: formatYooKassaMethodsList(me.payment_methods),
    };
  }

  /** USE-5: сайт перемещается в корзину и хранится 30 дней. */
  async function remove(userId: string, siteId: string) {
    await getOwnedSite(userId, siteId);
    await prisma.site.update({ where: { id: siteId }, data: { status: "deleted", deletedAt: new Date() } });
  }

  async function getOwnedPage(userId: string, siteId: string, pageId: string) {
    await getOwnedSite(userId, siteId);
    const page = await prisma.page.findFirst({ where: { id: pageId, siteId } });
    if (!page) throw notFound("Страница");
    return page;
  }

  /** FR3-4: автосохранение содержимого страницы. Содержимое уже проверено по схеме в маршруте. */
  async function saveContent(userId: string, siteId: string, pageId: string, content: Block[]) {
    await getOwnedPage(userId, siteId, pageId);
    const page = await prisma.page.update({
      where: { id: pageId },
      data: { content: content as unknown as Prisma.InputJsonValue },
    });
    await prisma.site.update({ where: { id: siteId }, data: { updatedAt: new Date() } });
    return { id: page.id, updatedAt: page.updatedAt };
  }

  function checkSlug(slug: string) {
    if (!isValidPageSlug(slug)) {
      throw new HttpError(400, "Адрес страницы: латинские буквы, цифры и дефис", "BAD_SLUG");
    }
  }

  async function addPage(userId: string, siteId: string, input: { title: string; slug?: string }) {
    await getOwnedSite(userId, siteId);
    const slug = input.slug?.trim() || slugify(input.title) || `page-${randomBytes(2).toString("hex")}`;
    checkSlug(slug);
    const last = await prisma.page.findFirst({ where: { siteId }, orderBy: { sortOrder: "desc" } });
    try {
      const page = await prisma.page.create({
        data: {
          siteId,
          title: input.title.trim(),
          slug,
          sortOrder: (last?.sortOrder ?? -1) + 1,
          content: [createBlock("header"), createBlock("text"), createBlock("footer")] as unknown as Prisma.InputJsonValue,
        },
      });
      return { id: page.id };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new HttpError(409, "Страница с таким адресом уже есть", "SLUG_TAKEN");
      }
      throw e;
    }
  }

  /** UC-14: заголовок, адрес и SEO-параметры страницы; FR14-2: адрес уникален в пределах сайта. */
  async function updatePage(
    userId: string,
    siteId: string,
    pageId: string,
    input: { title?: string; slug?: string; seo?: Record<string, string | undefined> },
  ) {
    const page = await getOwnedPage(userId, siteId, pageId);
    if (input.slug !== undefined) {
      checkSlug(input.slug);
      if (page.slug === HOME_SLUG && input.slug !== HOME_SLUG) {
        throw new HttpError(400, "Адрес главной страницы изменить нельзя", "HOME_SLUG");
      }
    }
    try {
      await prisma.page.update({
        where: { id: pageId },
        data: {
          ...(input.title ? { title: input.title.trim() } : {}),
          ...(input.slug ? { slug: input.slug } : {}),
          ...(input.seo ? { seo: input.seo as Prisma.InputJsonValue } : {}),
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new HttpError(409, "Страница с таким адресом уже есть", "SLUG_TAKEN");
      }
      throw e;
    }
  }

  async function removePage(userId: string, siteId: string, pageId: string) {
    const page = await getOwnedPage(userId, siteId, pageId);
    if (page.slug === HOME_SLUG) throw new HttpError(400, "Главную страницу удалить нельзя", "HOME_PAGE");
    await prisma.page.delete({ where: { id: pageId } });
  }

  async function reorderPages(userId: string, siteId: string, ids: string[]) {
    await getOwnedSite(userId, siteId);
    const pages = await prisma.page.findMany({ where: { siteId }, select: { id: true } });
    const known = new Set(pages.map((p) => p.id));
    if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
      throw new HttpError(400, "Список страниц не совпадает с сайтом");
    }
    await prisma.$transaction(ids.map((id, i) => prisma.page.update({ where: { id }, data: { sortOrder: i } })));
  }

  return { getOwnedSite, list, create, get, update, testYooKassa, remove, saveContent, addPage, updatePage, removePage, reorderPages };
}

export type SitesService = ReturnType<typeof createSitesService>;
