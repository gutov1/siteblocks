import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Block, SiteTheme } from '@siteblocks/blocks';
import type { PageSeo, SiteDetail, SiteSummary, TemplateSummary } from './api.types';

/**
 * Обертка над REST API сайтов. HttpClient возвращает Observable (поток RxJS);
 * firstValueFrom превращает его в Promise, чтобы в компонентах можно было писать async/await.
 */
@Injectable({ providedIn: 'root' })
export class SitesApi {
  private readonly http = inject(HttpClient);

  list(): Promise<SiteSummary[]> {
    return firstValueFrom(this.http.get<{ sites: SiteSummary[] }>('/api/sites')).then((r) => r.sites);
  }

  templates(): Promise<TemplateSummary[]> {
    return firstValueFrom(this.http.get<{ templates: TemplateSummary[] }>('/api/templates')).then((r) => r.templates);
  }

  create(name: string, templateId: string | null): Promise<SiteDetail> {
    return firstValueFrom(this.http.post<{ site: SiteDetail }>('/api/sites', { name, templateId })).then((r) => r.site);
  }

  get(siteId: string): Promise<SiteDetail> {
    return firstValueFrom(this.http.get<{ site: SiteDetail }>(`/api/sites/${siteId}`)).then((r) => r.site);
  }

  update(
    siteId: string,
    data: { name?: string; theme?: SiteTheme; notifications?: { email?: string; telegramChatId?: string } },
  ): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/sites/${siteId}`, data)).then(() => undefined);
  }

  remove(siteId: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/sites/${siteId}`)).then(() => undefined);
  }

  saveContent(siteId: string, pageId: string, content: Block[]): Promise<{ updatedAt: string }> {
    return firstValueFrom(
      this.http.put<{ page: { updatedAt: string } }>(`/api/sites/${siteId}/pages/${pageId}/content`, { content }),
    ).then((r) => r.page);
  }

  addPage(siteId: string, title: string, slug?: string): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ page: { id: string } }>(`/api/sites/${siteId}/pages`, { title, slug })).then(
      (r) => r.page,
    );
  }

  updatePage(siteId: string, pageId: string, data: { title?: string; slug?: string; seo?: PageSeo }): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/sites/${siteId}/pages/${pageId}`, data)).then(() => undefined);
  }

  removePage(siteId: string, pageId: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/sites/${siteId}/pages/${pageId}`)).then(() => undefined);
  }
}
