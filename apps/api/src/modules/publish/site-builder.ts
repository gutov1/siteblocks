import { renderPage, siteCss, type Block, type SiteTheme } from "@siteblocks/blocks";

export interface BuildPage {
  title: string;
  slug: string;
  content: Block[];
  seo?: { title?: string; description?: string; ogImage?: string } | null;
}

export interface BuildInput {
  siteId: string;
  siteName: string;
  theme: SiteTheme;
  pages: BuildPage[];
  /** Адрес, на который формы отправляют заявки, например http://localhost:3000/api/public/forms */
  formEndpoint: string;
  /** Адрес сайта для sitemap.xml и canonical, например http://salon.localhost:3000 */
  baseUrl: string;
  /**
   * publish — изображения остаются по адресам /uploads/… (их отдает сервер платформы);
   * export  — изображения копируются в папку images/ архива, адреса переписываются на относительные.
   */
  mode: "publish" | "export";
}

export interface BuiltSite {
  /** путь файла внутри сайта → содержимое */
  files: Map<string, string>;
  /** для экспорта: адреса загруженных изображений, которые нужно положить в images/ */
  uploads: Set<string>;
}

const UPLOAD_RE = /\/uploads\/(?:[0-9a-f-]{36}|templates\/[a-z0-9-]+)\/([0-9a-z-]+\.(?:png|jpg|webp|gif))/g;

export function pagePath(slug: string): string {
  return slug === "index" ? "index.html" : `${slug}/index.html`;
}

/** Собирает все файлы сайта: страницы, общий CSS, sitemap.xml и robots.txt (FR6-2, FR6-5). */
export function buildSite(input: BuildInput): BuiltSite {
  const files = new Map<string, string>();
  const uploads = new Set<string>();
  const allBlocks = input.pages.flatMap((p) => p.content);

  files.set("styles.css", siteCss(input.theme, allBlocks));
  const cssSuffix = input.mode === "publish" ? `?v=${Date.now()}` : "";

  for (const page of input.pages) {
    const depth = page.slug === "index" ? "" : "../";
    const url = `${input.baseUrl}/${page.slug === "index" ? "" : `${page.slug}/`}`;
    let html = renderPage({
      siteName: input.siteName,
      siteId: input.siteId,
      pageTitle: page.title,
      seo: page.seo,
      blocks: page.content,
      cssHref: `${depth}styles.css${cssSuffix}`,
      formEndpoint: input.formEndpoint,
      canonicalUrl: input.mode === "publish" ? url : undefined,
    });
    if (input.mode === "export") {
      html = html.replace(UPLOAD_RE, (match, file: string) => {
        uploads.add(match);
        return `${depth}images/${file}`;
      });
    }
    files.set(pagePath(page.slug), html);
  }

  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = input.pages
    .map((p) => `  <url><loc>${input.baseUrl}/${p.slug === "index" ? "" : `${p.slug}/`}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join("\n");
  files.set(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
  files.set("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${input.baseUrl}/sitemap.xml\n`);
  return { files, uploads };
}
