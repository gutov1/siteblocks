import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import fp from "fastify-plugin";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "../env.js";
import { RESERVED_SUBDOMAINS } from "../lib/slug.js";
import type { Storage } from "../lib/storage.js";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const CACHE_TTL_MS = 30_000;

/**
 * Хостинг опубликованных сайтов.
 *
 * Хук onRequest смотрит на заголовок Host каждого запроса:
 *   salon.localhost:3000   → сайт с поддоменом salon
 *   my-salon.ru            → сайт с подключенным и подтвержденным доменом (UC-7)
 *   localhost:3000         → обычный запрос к API платформы
 * Если адрес принадлежит сайту, запрос не доходит до маршрутов API: файл отдается прямо из хука.
 */
export default fp<{ prisma: PrismaClient; env: Env; storage: Storage }>(async (app, { prisma, env, storage }) => {
  const cache = new Map<string, { siteId: string | null; status: string | null; at: number }>();
  const apiHost = new URL(env.PUBLIC_API_URL).hostname;
  const baseSuffix = `.${env.SITES_BASE_DOMAIN}`;

  async function lookup(hostname: string) {
    const hit = cache.get(hostname);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit;
    let site: { id: string; status: string } | null = null;
    if (hostname.endsWith(baseSuffix)) {
      const sub = hostname.slice(0, -baseSuffix.length);
      if (!sub.includes(".") && !RESERVED_SUBDOMAINS.has(sub)) {
        site = await prisma.site.findUnique({ where: { subdomain: sub }, select: { id: true, status: true } });
      }
    } else {
      const domain = await prisma.domain.findFirst({
        where: { hostname, dnsStatus: "verified" },
        select: { site: { select: { id: true, status: true } } },
      });
      site = domain?.site ?? null;
    }
    const entry = { siteId: site?.id ?? null, status: site?.status ?? null, at: Date.now() };
    cache.set(hostname, entry);
    return entry;
  }

  /** Сбрасывает кэш адресов (после публикации или подключения домена). */
  app.decorate("invalidateSiteHosts", () => cache.clear());

  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const hostname = req.hostname.split(":")[0]!.toLowerCase();
    if (hostname === apiHost || hostname === env.SITES_BASE_DOMAIN || hostname === "127.0.0.1") return;
    // изображения сайтов отдает общий маршрут /uploads, проверка доступности домена для Caddy — /api/internal
    if (req.url.startsWith("/uploads/") || req.url.startsWith("/api/internal/")) return;

    const site = await lookup(hostname);
    if (!site.siteId || site.status !== "published") {
      return reply.code(404).type("text/html; charset=utf-8").send(notFoundPage("Сайт не найден или не опубликован"));
    }
    if (req.method !== "GET" && req.method !== "HEAD") return reply.code(405).send();

    const file = await resolveFile(storage.siteDir(site.siteId), req.url);
    if (!file) return reply.code(404).type("text/html; charset=utf-8").send(notFoundPage("Страница не найдена"));
    if (file.redirect) return reply.redirect(file.redirect, 301);

    const body = await readFile(file.path);
    const ext = path.extname(file.path);
    return reply
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "strict-origin-when-cross-origin")
      .header(
        "Content-Security-Policy",
        `default-src 'self'; img-src * data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://rutube.ru; connect-src ${env.PUBLIC_API_URL}; form-action ${env.PUBLIC_API_URL} https://yoomoney.ru https://yookassa.ru; frame-ancestors 'self'`,
      )
      .header("Cache-Control", ext === ".html" || ext === ".css" ? "no-cache" : "public, max-age=300")
      .type(TYPES[ext] ?? "application/octet-stream")
      .send(body);
  });
});

/** Путь запроса → файл в папке сайта. Выход за пределы папки (../) невозможен. */
async function resolveFile(root: string, url: string): Promise<{ path: string; redirect?: string } | null> {
  const pathname = decodeURIComponent(url.split("?")[0]!.split("#")[0]!);
  const clean = path.posix.normalize(pathname).replace(/^(\.\.(\/|$))+/, "");
  const full = path.join(root, clean);
  if (!full.startsWith(root)) return null;
  const isFile = async (p: string) => (await stat(p).catch(() => null))?.isFile() ?? false;

  if (clean.endsWith("/")) {
    const index = path.join(full, "index.html");
    return (await isFile(index)) ? { path: index } : null;
  }
  if (await isFile(full)) return { path: full };
  // /uslugi → /uslugi/ (адрес страницы всегда с косой чертой на конце)
  if (await isFile(path.join(full, "index.html"))) return { path: "", redirect: `${clean}/` };
  return null;
}

function notFoundPage(message: string): string {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>404</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#1c2430"><div style="text-align:center"><h1 style="font-size:64px;margin:0">404</h1><p>${message}</p><p style="color:#667085">Сайт создан на SiteBlocks</p></div></body></html>`;
}

declare module "fastify" {
  interface FastifyInstance {
    invalidateSiteHosts: () => void;
  }
}
