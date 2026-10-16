import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { SiteDetail, TemplateSummary, User } from '../../core/api.types';
import { readApiError } from '../../core/auth.service';
import { SitesApi } from '../../core/sites.api';
import { SitePreview } from '../../shared/site-preview';

/**
 * Окно создания сайта (UC-2): название + выбор шаблона с фильтром по отраслям (FR2-1).
 * Здесь используется шаблонная форма ([(ngModel)]) — для одного поля она проще реактивной.
 */
@Component({
  selector: 'app-create-site-dialog',
  imports: [FormsModule, RouterLink, SitePreview],
  templateUrl: './create-site-dialog.html',
  styleUrl: './create-site-dialog.css',
})
export class CreateSiteDialog {
  private readonly api = inject(SitesApi);

  readonly user = input.required<User>();
  readonly created = output<SiteDetail>();
  readonly closed = output<void>();

  protected name = '';
  protected readonly templates = signal<TemplateSummary[]>([]);
  protected readonly category = signal<string>('all');
  /** null — пустой сайт */
  protected readonly selected = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<{ message: string; code?: string } | null>(null);

  protected readonly categories = computed(() => [...new Set(this.templates().map((t) => t.category))].sort());
  protected readonly visible = computed(() =>
    this.category() === 'all' ? this.templates() : this.templates().filter((t) => t.category === this.category()),
  );

  constructor() {
    this.api
      .templates()
      .then((t) => this.templates.set(t))
      .catch(() => this.templates.set([]));
  }

  protected locked(t: TemplateSummary): boolean {
    return t.isPremium && this.user().plan.code === 'start';
  }

  protected pick(t: TemplateSummary | null): void {
    if (t && this.locked(t)) return;
    this.selected.set(t?.id ?? null);
    if (t && !this.name.trim()) this.name = t.name;
  }

  protected async create(): Promise<void> {
    if (!this.name.trim()) {
      this.error.set({ message: 'Введите название сайта' });
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      this.created.emit(await this.api.create(this.name.trim(), this.selected()));
    } catch (err) {
      const e = readApiError(err);
      this.error.set({ message: e.message, code: e.code });
    } finally {
      this.busy.set(false);
    }
  }
}
