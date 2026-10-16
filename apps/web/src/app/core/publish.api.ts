import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Результат проверки сайта перед публикацией (FR6-1). */
export interface PublishCheck {
  level: 'error' | 'warning';
  page: string;
  message: string;
}

export interface SiteVersion {
  id: string;
  number: number;
  isPublished: boolean;
  createdAt: string;
}

export interface ExportJob {
  id: string;
  status: 'queued' | 'running' | 'ready' | 'failed';
  archiveUrl: string | null;
  validationReport: { errors: number; warnings: number; pages: { page: string; errors: number; warnings: number }[] } | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class PublishApi {
  private readonly http = inject(HttpClient);

  /** UC-6. force = true — опубликовать, несмотря на предупреждения проверки. */
  publish(siteId: string, force = false): Promise<{ published: boolean; checks: PublishCheck[]; versionNumber?: number }> {
    return firstValueFrom(this.http.post<{ published: boolean; checks: PublishCheck[]; versionNumber?: number }>(`/api/sites/${siteId}/publish`, { force }));
  }

  unpublish(siteId: string): Promise<void> {
    return firstValueFrom(this.http.post(`/api/sites/${siteId}/unpublish`, {})).then(() => undefined);
  }

  /** UC-12: история версий за 30 дней. */
  versions(siteId: string): Promise<SiteVersion[]> {
    return firstValueFrom(this.http.get<{ versions: SiteVersion[] }>(`/api/sites/${siteId}/versions`)).then((r) => r.versions);
  }

  restore(siteId: string, versionId: string): Promise<void> {
    return firstValueFrom(this.http.post(`/api/sites/${siteId}/versions/${versionId}/restore`, {})).then(() => undefined);
  }

  /** UC-9: экспорт сайта в ZIP. */
  startExport(siteId: string): Promise<ExportJob> {
    return firstValueFrom(this.http.post<{ job: ExportJob }>(`/api/sites/${siteId}/export`, {})).then((r) => r.job);
  }
}
