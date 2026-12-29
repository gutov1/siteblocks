import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { SiteDetail, SiteSummary } from '../../core/api.types';
import { AuthService, readApiError } from '../../core/auth.service';
import { publishedSiteUrl } from '../../core/config';
import { SitesApi } from '../../core/sites.api';
import { Topbar } from '../../shared/topbar';
import { CreateSiteDialog } from './create-site-dialog';

const STATUS_LABEL: Record<string, string> = {
  draft: 'Черновик',
  published: 'Опубликован',
  unpublished: 'Снят с публикации',
};

@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, RouterLink, Topbar, CreateSiteDialog],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly auth = inject(AuthService);
  private readonly api = inject(SitesApi);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly sites = signal<SiteSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly creating = signal(false);
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly siteUrl = publishedSiteUrl;

  /** computed пересчитывается автоматически, если у пользователя сменится тариф. */
  protected readonly siteLimit = computed(() => {
    const max = this.user()?.plan.maxSites;
    return max === null || max === undefined ? 'без ограничений' : `до ${max}`;
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.sites.set(await this.api.list());
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }

  protected async onCreated(site: SiteDetail): Promise<void> {
    this.creating.set(false);
    this.sites.update((list) => {
      const summary: SiteSummary = {
        id: site.id,
        name: site.name,
        subdomain: site.subdomain,
        status: site.status,
        pagesCount: site.pages.length,
        templateName: null,
        publishedAt: site.publishedAt,
        updatedAt: site.updatedAt,
      };
      return list ? [summary, ...list.filter((s) => s.id !== site.id)] : [summary];
    });
    void this.load();
    await this.router.navigate(['/sites', site.id, 'edit']);
  }

  protected async remove(site: SiteSummary): Promise<void> {
    // USE-5: удаление требует подтверждения; сайт хранится в корзине 30 дней
    if (!confirm(`Удалить сайт «${site.name}»? Он будет храниться в корзине 30 дней.`)) return;
    await this.api.remove(site.id);
    this.sites.update((list) => list?.filter((s) => s.id !== site.id) ?? null);
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
