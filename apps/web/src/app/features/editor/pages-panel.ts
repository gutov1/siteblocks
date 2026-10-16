import { Component, inject, signal } from '@angular/core';
import { readApiError } from '../../core/auth.service';
import { SitesApi } from '../../core/sites.api';
import { EditorStore } from './editor-store';

/** Список страниц сайта: переключение, добавление, удаление. */
@Component({
  selector: 'app-pages-panel',
  template: `
    <div class="pages">
      @for (p of store.site()?.pages ?? []; track p.id) {
        <div class="page" [class.active]="p.id === store.pageId()">
          <button class="open" type="button" (click)="store.openPage(p.id)">
            <span class="title">{{ p.title }}</span>
            <span class="slug">/{{ p.slug === 'index' ? '' : p.slug }}</span>
          </button>
          @if (p.slug !== 'index') {
            <button class="del" type="button" title="Удалить страницу" (click)="remove(p.id, p.title)">✕</button>
          }
        </div>
      }
    </div>
    <form class="add" (submit)="$event.preventDefault(); add()">
      <input placeholder="Новая страница, например «Услуги»" [value]="title()" (input)="title.set($any($event.target).value)" maxlength="255" />
      <button class="btn btn-primary" type="submit" [disabled]="!title().trim()">Добавить</button>
    </form>
    @if (error()) {
      <div class="field-error">{{ error() }}</div>
    }
  `,
  styles: `
    :host { display: block; padding: 12px; overflow: auto; }
    .page { display: flex; align-items: center; border-radius: 8px; margin-bottom: 4px; }
    .page.active { background: #edf2ff; }
    .open { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 8px 10px; border: 0; background: none; cursor: pointer; font: inherit; text-align: left; }
    .title { font-weight: 600; font-size: 14px; }
    .slug { font-size: 12px; color: var(--muted); }
    .del { border: 0; background: none; color: var(--muted); cursor: pointer; padding: 6px 10px; }
    .del:hover { color: var(--danger); }
    .add { display: grid; gap: 8px; margin-top: 12px; }
    .add input { padding: 8px 10px; border: 1px solid var(--border); border-radius: 7px; font: inherit; font-size: 14px; }
  `,
})
export class PagesPanel {
  protected readonly store = inject(EditorStore);
  private readonly api = inject(SitesApi);
  protected readonly title = signal('');
  protected readonly error = signal<string | null>(null);

  protected async add(): Promise<void> {
    const site = this.store.site();
    if (!site || !this.title().trim()) return;
    this.error.set(null);
    try {
      await this.store.flush();
      const { id } = await this.api.addPage(site.id, this.title().trim());
      const fresh = await this.api.get(site.id);
      this.store.patchSite(() => fresh);
      this.store.openPage(id);
      this.title.set('');
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }

  protected async remove(pageId: string, title: string): Promise<void> {
    const site = this.store.site();
    if (!site || !confirm(`Удалить страницу «${title}»?`)) return;
    try {
      await this.api.removePage(site.id, pageId);
      this.store.patchSite((s) => ({ ...s, pages: s.pages.filter((p) => p.id !== pageId) }));
      if (this.store.pageId() === pageId) this.store.openPage(this.store.site()?.pages[0]?.id ?? null);
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }
}
