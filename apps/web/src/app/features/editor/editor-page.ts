import { Component, HostListener, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readApiError } from '../../core/auth.service';
import { publishedSiteUrl } from '../../core/config';
import { PublishApi, type PublishCheck } from '../../core/publish.api';
import { SitesApi } from '../../core/sites.api';
import { BlockPalette } from './block-palette';
import { EditorCanvas } from './editor-canvas';
import { EditorStore, type Device } from './editor-store';
import { Inspector } from './inspector';
import { PagesPanel } from './pages-panel';
import { VersionsDialog } from './versions-dialog';

const SAVE_LABEL = {
  saved: 'Все изменения сохранены',
  dirty: 'Есть несохраненные изменения…',
  saving: 'Сохранение…',
  offline: 'Нет соединения',
  error: 'Ошибка сохранения',
} as const;

/**
 * Страница редактора: /sites/:siteId/edit.
 *
 * providers: [EditorStore] — у каждого открытого редактора свое хранилище состояния;
 * дочерние компоненты (панель блоков, холст, инспектор) получают ЭТОТ ЖЕ экземпляр через inject().
 */
@Component({
  selector: 'app-editor-page',
  imports: [RouterLink, BlockPalette, EditorCanvas, Inspector, PagesPanel, VersionsDialog],
  providers: [EditorStore],
  templateUrl: './editor-page.html',
  styleUrl: './editor-page.css',
})
export class EditorPage {
  protected readonly store = inject(EditorStore);
  private readonly sites = inject(SitesApi);
  private readonly publishApi = inject(PublishApi);

  /** Параметр маршрута :siteId приходит как input благодаря withComponentInputBinding() в app.config.ts */
  readonly siteId = input.required<string>();

  protected readonly leftTab = signal<'blocks' | 'pages'>('blocks');
  protected readonly loadError = signal<string | null>(null);
  protected readonly saveLabel = computed(() => SAVE_LABEL[this.store.saveStatus()]);
  protected readonly devices: { id: Device; label: string; icon: string }[] = [
    { id: 'desktop', label: 'Компьютер', icon: '🖥' },
    { id: 'tablet', label: 'Планшет', icon: '▭' },
    { id: 'mobile', label: 'Смартфон', icon: '📱' },
  ];

  protected readonly publishing = signal(false);
  protected readonly publishResult = signal<{ url?: string; error?: string; checks: PublishCheck[] } | null>(null);
  protected readonly versionsOpen = signal(false);

  constructor() {
    // effect выполняется при первом запуске и каждый раз, когда меняется прочитанный в нем сигнал (siteId)
    effect(() => {
      const id = this.siteId();
      this.loadError.set(null);
      this.sites
        .get(id)
        .then((site) => this.store.load(site))
        .catch((err) => this.loadError.set(readApiError(err).message));
    });
  }

  /** Горячие клавиши (FR3-5): Ctrl/⌘+Z — отменить, Ctrl/⌘+Shift+Z или Ctrl+Y — повторить, Delete — удалить блок. */
  @HostListener('document:keydown', ['$event'])
  protected onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement;
    const typing = target.closest('input, textarea, select, [contenteditable]');
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      if (e.shiftKey) this.store.redo();
      else this.store.undo();
    } else if (mod && e.key.toLowerCase() === 'y' && !typing) {
      e.preventDefault();
      this.store.redo();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && this.store.selectedId()) {
      e.preventDefault();
      this.store.remove(this.store.selectedId()!);
    } else if (e.key === 'Escape' && !typing) {
      this.store.selectedId.set(null);
    }
  }

  /** Предупреждение браузера при закрытии вкладки с несохраненными изменениями. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(e: BeforeUnloadEvent): void {
    if (this.store.saveStatus() !== 'saved') e.preventDefault();
  }

  protected previewUrl(): string | null {
    const site = this.store.site();
    return site?.status === 'published' ? publishedSiteUrl(site.subdomain) : null;
  }

  /** UC-6: публикация. Сначала сохраняем все изменения, затем сервер проверяет сайт и публикует его. */
  protected async publish(force = false): Promise<void> {
    const site = this.store.site();
    if (!site) return;
    this.publishing.set(true);
    this.publishResult.set(null);
    try {
      await this.store.flush();
      const res = await this.publishApi.publish(site.id, force);
      if (res.published) {
        this.store.patchSite((s) => ({ ...s, status: 'published', publishedAt: new Date().toISOString() }));
        this.publishResult.set({ url: publishedSiteUrl(site.subdomain), checks: res.checks });
      } else {
        this.publishResult.set({ checks: res.checks });
      }
    } catch (err) {
      this.publishResult.set({ error: readApiError(err).message, checks: [] });
    } finally {
      this.publishing.set(false);
    }
  }

  protected async onRestored(): Promise<void> {
    this.versionsOpen.set(false);
    const site = await this.sites.get(this.siteId());
    this.store.load(site, this.store.pageId() ?? undefined);
  }
}
