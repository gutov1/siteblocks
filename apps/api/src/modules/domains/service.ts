import { createHmac } from "node:crypto";
import { domainToASCII } from "node:url";
import { Resolver } from "node:dns/promises";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { Env } from "../../env.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { getActivePlan } from "../../lib/plans.js";
import type { SitesService } from "../sites/service.js";

/** FR7-2: автоматическая проверка DNS каждый час в течение 72 часов. */
export const DNS_RECHECK_HOURS = 72;
/** Срок действия сертификата Let's Encrypt — 90 дней; BR-8: продление за 30 дней до окончания. */
export const SSL_LIFETIME_DAYS = 90;
export const SSL_RENEW_BEFORE_DAYS = 30;

export type TxtResolver = (name: string) => Promise<string[][]>;

/** Настоящий DNS-запрос к публичным серверам (с ограничением времени ожидания). */
export function systemTxtResolver(): TxtResolver {
  const resolver = new Resolver({ timeout: 5000, tries: 2 });
  resolver.setServers(["1.1.1.1", "8.8.8.8", "77.88.8.8"]);
  return (name) => resolver.resolveTxt(name);
}

/** Имя домена: латиница или кириллица (переводится в punycode), без протокола и пути. */
export function normalizeHostname(input: string): string | null {
  const raw = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
  const ascii = domainToASCII(raw);
  if (!ascii || ascii.length > 253) return null;
  const labels = ascii.split(".");
  if (labels.length < 2) return null;
  const ok = labels.every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) && /^[a-z0-9-]{2,63}$/.test(labels.at(-1)!);
  return ok ? ascii : null;
}

export function createDomainsService(deps: {
  prisma: PrismaClient;
  env: Env;
  sites: SitesService;
  resolveTxt: TxtResolver;
  onChange?: () => void;
}) {
  const { prisma, env, sites, resolveTxt } = deps;

  /** Код подтверждения владения доменом: вычисляется из секрета сервера, поэтому его не нужно хранить в базе. */
  function token(domainId: string): string {
    return createHmac("sha256", env.JWT_SECRET).update(`domain:${domainId}`).digest("hex").slice(0, 24);
  }

  function instructions(domain: { id: string; hostname: string }) {
    return {
      txt: { name: `_siteblocks.${domain.hostname}`, value: `sb-verify=${token(domain.id)}` },
      target: env.PLATFORM_IP
        ? { type: "A", name: domain.hostname, value: env.PLATFORM_IP }
        : { type: "CNAME", name: domain.hostname, value: `sites.${env.SITES_BASE_DOMAIN}` },
    };
  }

  function view(d: { id: string; hostname: string; dnsStatus: string; sslStatus: string; sslExpiresAt: Date | null; verifiedAt: Date | null; createdAt: Date }) {
    return {
      id: d.id,
      hostname: d.hostname,
      dnsStatus: d.dnsStatus,
      sslStatus: d.sslStatus,
      sslExpiresAt: d.sslExpiresAt,
      verifiedAt: d.verifiedAt,
      createdAt: d.createdAt,
      instructions: instructions(d),
      sslSimulated: env.SSL_MODE === "simulate",
    };
  }

  async function list(userId: string, siteId: string) {
    await sites.getOwnedSite(userId, siteId);
    const domains = await prisma.domain.findMany({ where: { siteId }, orderBy: { createdAt: "asc" } });
    return domains.map(view);
  }

  /** UC-7, шаг 1–2: пользователь вводит домен, система показывает нужные DNS-записи. BR-2: только «Бизнес» и «Про». */
  async function add(userId: string, siteId: string, input: string) {
    await sites.getOwnedSite(userId, siteId);
    const plan = await getActivePlan(prisma, userId);
    if (!plan.customDomain) {
      throw new HttpError(403, "Собственный домен доступен на тарифах «Бизнес» и «Про»", "PLAN_REQUIRED");
    }
    const hostname = normalizeHostname(input);
    if (!hostname) throw new HttpError(400, "Некорректное доменное имя, пример: my-salon.ru", "BAD_DOMAIN");
    if (hostname === env.SITES_BASE_DOMAIN || hostname.endsWith(`.${env.SITES_BASE_DOMAIN}`)) {
      throw new HttpError(400, "Это адрес самой платформы — укажите свой домен", "BAD_DOMAIN");
    }
    try {
      const domain = await prisma.domain.create({ data: { siteId, hostname } });
      return view(domain);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new HttpError(409, "Этот домен уже подключен к другому сайту", "DOMAIN_TAKEN");
      }
      throw e;
    }
  }

  async function getOwned(userId: string, domainId: string) {
    const domain = await prisma.domain.findFirst({ where: { id: domainId, site: { userId } } });
    if (!domain) throw notFound("Домен");
    return domain;
  }

  /** Выпуск SSL-сертификата. В режиме caddy сертификат получает веб-сервер Caddy (on-demand TLS). */
  async function issueSsl(domainId: string) {
    const now = Date.now();
    await prisma.domain.update({
      where: { id: domainId },
      data:
        env.SSL_MODE === "simulate"
          ? { sslStatus: "active", sslExpiresAt: new Date(now + SSL_LIFETIME_DAYS * 86_400_000) }
          : { sslStatus: "issuing" },
    });
  }

  /** UC-7, шаг 4–5 / FR7-2, FR7-3: проверка TXT-записи и, при успехе, выпуск сертификата. */
  async function verify(domainId: string): Promise<boolean> {
    const domain = await prisma.domain.findUniqueOrThrow({ where: { id: domainId } });
    const expected = instructions(domain).txt;
    let found = false;
    try {
      const records = await resolveTxt(expected.name);
      found = records.some((chunks) => chunks.join("").trim() === expected.value);
    } catch {
      found = false; // запись не найдена или DNS недоступен
    }
    if (!found) {
      const expired = Date.now() - domain.createdAt.getTime() > DNS_RECHECK_HOURS * 3_600_000;
      if (expired && domain.dnsStatus !== "verified") {
        await prisma.domain.update({ where: { id: domainId }, data: { dnsStatus: "failed" } });
      }
      return false;
    }
    await prisma.domain.update({ where: { id: domainId }, data: { dnsStatus: "verified", verifiedAt: new Date() } });
    await issueSsl(domainId);
    deps.onChange?.();
    return true;
  }

  async function check(userId: string, domainId: string) {
    const domain = await getOwned(userId, domainId);
    const ok = await verify(domain.id);
    const fresh = await prisma.domain.findUniqueOrThrow({ where: { id: domain.id } });
    return { verified: ok, domain: view(fresh) };
  }

  async function remove(userId: string, domainId: string) {
    const domain = await getOwned(userId, domainId);
    await prisma.domain.delete({ where: { id: domain.id } });
    deps.onChange?.();
  }

  /** Фоновая задача (каждый час): повторная проверка ожидающих доменов в течение 72 часов. */
  async function recheckPending() {
    const since = new Date(Date.now() - DNS_RECHECK_HOURS * 3_600_000);
    const pending = await prisma.domain.findMany({ where: { dnsStatus: "pending", createdAt: { gte: since } } });
    for (const d of pending) await verify(d.id);
    await prisma.domain.updateMany({ where: { dnsStatus: "pending", createdAt: { lt: since } }, data: { dnsStatus: "failed" } });
    return pending.length;
  }

  /** Фоновая задача (раз в сутки): BR-8 / FR7-4 — продление сертификатов за 30 дней до окончания. */
  async function renewCertificates() {
    const border = new Date(Date.now() + SSL_RENEW_BEFORE_DAYS * 86_400_000);
    const expiring = await prisma.domain.findMany({ where: { dnsStatus: "verified", sslStatus: "active", sslExpiresAt: { lt: border } } });
    for (const d of expiring) await issueSsl(d.id);
    return expiring.length;
  }

  /** Для Caddy (on_demand_tls ask): выпускать сертификат только для подтвержденных доменов. */
  async function isServedDomain(hostname: string) {
    const d = await prisma.domain.findFirst({ where: { hostname, dnsStatus: "verified" } });
    return Boolean(d);
  }

  return { list, add, check, remove, verify, recheckPending, renewCertificates, isServedDomain, token };
}

export type DomainsService = ReturnType<typeof createDomainsService>;
