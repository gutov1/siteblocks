/** Типы ответов API. Совпадают с тем, что возвращает сервер (apps/api/src/modules/auth/service.ts). */

export interface Plan {
  code: 'start' | 'business' | 'pro';
  name: string;
  maxSites: number | null;
  customDomain: boolean;
  exportAllowed: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string | null;
  plan: Plan;
}

/** Тело ответа с ошибкой: общее сообщение, ошибки по полям формы и машиночитаемый код. */
export interface ApiErrorBody {
  error: string;
  fields?: Record<string, string>;
  code?: string;
}

export type SiteStatus = 'draft' | 'published' | 'unpublished' | 'deleted';

/** Карточка сайта в списке «Мои сайты». */
export interface SiteSummary {
  id: string;
  name: string;
  subdomain: string;
  status: SiteStatus;
  pagesCount: number;
  templateName: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface PageSeo {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface PageData {
  id: string;
  title: string;
  slug: string;
  sortOrder: number;
  content: import('@siteblocks/blocks').Block[];
  seo: PageSeo;
  updatedAt: string;
}

/** Сайт со всеми страницами — то, что загружает редактор. */
export interface SiteDetail {
  id: string;
  name: string;
  subdomain: string;
  status: SiteStatus;
  publishedAt: string | null;
  updatedAt: string;
  settings: {
    theme: import('@siteblocks/blocks').SiteTheme;
    notifications?: { email?: string; telegramChatId?: string };
  };
  pages: PageData[];
}

export interface TemplateSummary {
  id: string;
  name: string;
  category: string;
  isPremium: boolean;
  previewUrl: string | null;
  pages: string[];
  preview: { theme: Partial<import('@siteblocks/blocks').SiteTheme> | null; blocks: import('@siteblocks/blocks').Block[] };
}
