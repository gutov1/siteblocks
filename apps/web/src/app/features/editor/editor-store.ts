import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  createBlock,
  duplicateBlock,
  setByPath,
  type Block,
  type SiteTheme,
} from '@siteblocks/blocks';
import type { PageData, SiteDetail } from '../../core/api.types';
import { readApiError } from '../../core/auth.service';
import { SitesApi } from '../../core/sites.api';

export type Device = 'desktop' | 'tablet' | 'mobile';
export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'offline' | 'error';

/** Снимок состояния для истории отмены (FR3-5). */
interface Snapshot {
  blocks: Block[];
  theme: SiteTheme;
}

/** FR3-5: не менее 50 последних действий. */
const HISTORY_LIMIT = 50;
/** FR3-4: сохранить не позднее 2 секунд после изменения — ждем паузу 800 мс в вводе. */
const AUTOSAVE_DELAY = 800;
/** Изменения одного и того же поля, сделанные быстрее этого интервала, объединяются в одно действие истории. */
const MERGE_WINDOW = 1200;

const pendingKey = (pageId: string) => `sb:pending:${pageId}`;

/**
 * Хранилище состояния редактора.
 *
 * Сервис НЕ глобальный: он указан в providers компонента EditorPage, поэтому у каждого
 * открытого редактора свой экземпляр, и он уничтожается при уходе со страницы.
 *
 * Все изменения проходят через метод commit(): он сохраняет предыдущее состояние в историю
 * (для отмены) и запускает автосохранение. Компоненты не меняют сигналы напрямую — только
 * через методы хранилища. Так поведение редактора остается предсказуемым.
 */
@Injectable()
export class EditorStore {
  private readonly api = inject(SitesApi);

  readonly libraryOpen = signal(false);
  readonly libraryIndex = signal(0);
  readonly editDrawerOpen = signal(false);
  readonly editDrawerTab = signal<'content' | 'settings'>('content');

  // ------------------------------------------------------------------ состояние
  readonly site = signal<SiteDetail | null>(null);
  readonly pageId = signal<string | null>(null);
  readonly blocks = signal<Block[]>([]);
  readonly theme = signal<SiteTheme | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly device = signal<Device>('desktop');
  /** Идет перетаскивание (из панели блоков или внутри холста) — холст показывает место вставки. */
  readonly dragging = signal(false);
  readonly saveStatus = signal<SaveStatus>('saved');
  readonly saveError = signal<string | null>(null);

  private readonly past = signal<Snapshot[]>([]);
  private readonly future = signal<Snapshot[]>([]);
  private lastMerge: { key: string; at: number } | null = null;

  // ------------------------------------------------------------------ производные значения
  readonly page = computed<PageData | null>(() => this.site()?.pages.find((p) => p.id === this.pageId()) ?? null);
  readonly selected = computed(() => this.blocks().find((b) => b.id === this.selectedId()) ?? null);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  // ------------------------------------------------------------------ автосохранение
  private contentTimer: ReturnType<typeof setTimeout> | null = null;
  private themeTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setInterval> | null = null;
  private contentDirty = false;
  private themeDirty = false;

  constructor() {
    const onOnline = () => void this.flush();
    window.addEventListener('online', onOnline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', onOnline);
      if (this.retryTimer) clearInterval(this.retryTimer);
      void this.flush();
    });
  }

  /** Загрузка сайта в редактор. */
  load(site: SiteDetail, pageId?: string): void {
    this.site.set(site);
    this.theme.set(site.settings.theme);
    this.openPage(pageId ?? site.pages[0]?.id ?? null);
  }

  /** Переключение страницы: история отмены своя у каждой страницы. */
  openPage(pageId: string | null): void {
    void this.flush();
    const page = this.site()?.pages.find((p) => p.id === pageId) ?? null;
    this.pageId.set(page?.id ?? null);
    this.past.set([]);
    this.future.set([]);
    this.selectedId.set(null);
    this.lastMerge = null;

    let blocks = page?.content ?? [];
    // FR3-6: если в браузере остались несохраненные изменения (например, пропала сеть) — восстанавливаем их
    if (page) {
      try {
        const raw = localStorage.getItem(pendingKey(page.id));
        if (raw) {
          const pending = JSON.parse(raw) as { content: Block[]; at: number };
          if (pending.at > Date.parse(page.updatedAt)) {
            blocks = pending.content;
            this.contentDirty = true;
            this.scheduleContentSave();
          } else {
            localStorage.removeItem(pendingKey(page.id));
          }
        }
      } catch {
        // Игнорируем ошибки доступа к localStorage
      }
    }
    this.blocks.set(blocks);
  }

  // ------------------------------------------------------------------ команды редактора
  /**
   * Единая точка изменения состояния.
   * mergeKey — ключ «одного и того же действия» (например, ввод текста в одно поле):
   * быстрые последовательные изменения с одинаковым ключом не засоряют историю.
   */
  private commit(next: Partial<Snapshot>, mergeKey?: string): void {
    const current: Snapshot = { blocks: this.blocks(), theme: this.theme()! };
    const now = Date.now();
    const merge = mergeKey && this.lastMerge?.key === mergeKey && now - this.lastMerge.at < MERGE_WINDOW;
    if (!merge) {
      this.past.update((p) => [...p, current].slice(-HISTORY_LIMIT));
    }
    this.lastMerge = mergeKey ? { key: mergeKey, at: now } : null;
    this.future.set([]);

    if (next.blocks && next.blocks !== current.blocks) {
      this.blocks.set(next.blocks);
      this.markContentDirty();
    }
    if (next.theme && next.theme !== current.theme) {
      this.theme.set(next.theme);
      this.markThemeDirty();
    }
  }

  insertBlock(type: string, index: number): void {
    const block = createBlock(type);
    const blocks = [...this.blocks()];
    blocks.splice(Math.max(0, Math.min(index, blocks.length)), 0, block);
    this.commit({ blocks });
    this.selectedId.set(block.id);
  }

  moveBlock(from: number, to: number): void {
    if (from === to) return;
    const blocks = [...this.blocks()];
    const [moved] = blocks.splice(from, 1);
    if (!moved) return;
    blocks.splice(Math.max(0, Math.min(to, blocks.length)), 0, moved);
    this.commit({ blocks });
  }

  moveSelected(delta: -1 | 1): void {
    const index = this.blocks().findIndex((b) => b.id === this.selectedId());
    if (index < 0) return;
    this.moveBlock(index, index + delta);
  }

  duplicate(id: string): void {
    const index = this.blocks().findIndex((b) => b.id === id);
    const source = this.blocks()[index];
    if (!source) return;
    const copy = duplicateBlock(source);
    const blocks = [...this.blocks()];
    blocks.splice(index + 1, 0, copy);
    this.commit({ blocks });
    this.selectedId.set(copy.id);
  }

  remove(id: string): void {
    this.commit({ blocks: this.blocks().filter((b) => b.id !== id) });
    if (this.selectedId() === id) this.selectedId.set(null);
  }

  /** FR5-2: скрыть блок на смартфоне или компьютере. */
  toggleHidden(id: string, device: 'mobile' | 'desktop'): void {
    this.commit({
      blocks: this.blocks().map((b) =>
        b.id === id ? { ...b, hidden: { ...b.hidden, [device]: !b.hidden?.[device] } } : b,
      ),
    });
  }

  /** Изменение одного поля блока по пути вида "items.0.title" (из панели настроек или прямо на холсте). */
  updateField(id: string, path: string, value: unknown): void {
    this.commit(
      { blocks: this.blocks().map((b) => (b.id === id ? { ...b, props: setByPath(b.props, path, value) } : b)) },
      `${id}:${path}`,
    );
  }

  openBlockEdit(id: string, tab: 'content' | 'settings' = 'content'): void {
    this.selectedId.set(id);
    this.editDrawerTab.set(tab);
    this.editDrawerOpen.set(true);
    this.libraryOpen.set(false);
  }

  closeBlockEdit(): void {
    this.editDrawerOpen.set(false);
    this.selectedId.set(null);
  }

  openLibrary(index?: number): void {
    this.libraryIndex.set(index ?? this.blocks().length);
    this.libraryOpen.set(true);
    this.editDrawerOpen.set(false);
  }

  closeLibrary(): void {
    this.libraryOpen.set(false);
  }

  insertBlockAtLibrary(type: string): void {
    this.insertBlock(type, this.libraryIndex());
    this.libraryOpen.set(false);
  }

  updateBlockStyles(id: string, styles: Partial<import('@siteblocks/blocks').BlockStyleOverrides>): void {
    this.commit(
      {
        blocks: this.blocks().map((b) =>
          b.id === id ? { ...b, styles: { ...(b.styles ?? {}), ...styles } } : b,
        ),
      },
      `${id}:styles`,
    );
  }

  updateTheme(patch: Partial<SiteTheme>): void {
    const theme = this.theme();
    if (!theme) return;
    this.commit({ theme: { ...theme, ...patch } }, `theme:${Object.keys(patch).join(',')}`);
  }

  undo(): void {
    const prev = this.past().at(-1);
    if (!prev) return;
    this.past.update((p) => p.slice(0, -1));
    this.future.update((f) => [...f, { blocks: this.blocks(), theme: this.theme()! }]);
    this.restore(prev);
  }

  redo(): void {
    const next = this.future().at(-1);
    if (!next) return;
    this.future.update((f) => f.slice(0, -1));
    this.past.update((p) => [...p, { blocks: this.blocks(), theme: this.theme()! }]);
    this.restore(next);
  }

  private restore(s: Snapshot): void {
    this.lastMerge = null;
    if (s.blocks !== this.blocks()) {
      this.blocks.set(s.blocks);
      this.markContentDirty();
    }
    if (s.theme !== this.theme()) {
      this.theme.set(s.theme);
      this.markThemeDirty();
    }
    if (!this.blocks().some((b) => b.id === this.selectedId())) this.selectedId.set(null);
  }

  /** Локальные изменения сайта/страниц после операций в панелях (переименование, SEO, новая страница). */
  patchSite(fn: (site: SiteDetail) => SiteDetail): void {
    const site = this.site();
    if (site) this.site.set(fn(site));
  }

  // ------------------------------------------------------------------ сохранение
  private markContentDirty(): void {
    const pageId = this.pageId();
    if (!pageId) return;
    this.contentDirty = true;
    // сразу кладем копию в браузер — изменения не потеряются при закрытии вкладки (REL-1)
    localStorage.setItem(pendingKey(pageId), JSON.stringify({ content: this.blocks(), at: Date.now() }));
    this.scheduleContentSave();
  }

  private markThemeDirty(): void {
    this.themeDirty = true;
    this.saveStatus.set('dirty');
    if (this.themeTimer) clearTimeout(this.themeTimer);
    this.themeTimer = setTimeout(() => void this.saveTheme(), AUTOSAVE_DELAY);
  }

  private scheduleContentSave(): void {
    this.saveStatus.set('dirty');
    if (this.contentTimer) clearTimeout(this.contentTimer);
    this.contentTimer = setTimeout(() => void this.saveContent(), AUTOSAVE_DELAY);
  }

  /** Сохранить все немедленно (перед публикацией, сменой страницы, уходом из редактора). */
  async flush(): Promise<void> {
    if (this.contentTimer) clearTimeout(this.contentTimer);
    if (this.themeTimer) clearTimeout(this.themeTimer);
    await Promise.all([this.saveContent(), this.saveTheme()]);
  }

  private async saveContent(): Promise<void> {
    const site = this.site();
    const pageId = this.pageId();
    if (!this.contentDirty || !site || !pageId) return;
    const content = this.blocks();
    this.contentDirty = false;
    this.saveStatus.set('saving');
    try {
      const { updatedAt } = await this.api.saveContent(site.id, pageId, content);
      // если за время запроса пользователь что-то изменил — сохраним еще раз
      if (this.blocks() === content) localStorage.removeItem(pendingKey(pageId));
      this.patchSite((s) => ({
        ...s,
        pages: s.pages.map((p) => (p.id === pageId ? { ...p, content, updatedAt } : p)),
      }));
      this.afterSave();
    } catch (err) {
      this.contentDirty = true;
      this.onSaveError(err);
    }
  }

  private async saveTheme(): Promise<void> {
    const site = this.site();
    const theme = this.theme();
    if (!this.themeDirty || !site || !theme) return;
    this.themeDirty = false;
    this.saveStatus.set('saving');
    try {
      await this.api.update(site.id, { theme });
      this.patchSite((s) => ({ ...s, settings: { ...s.settings, theme } }));
      this.afterSave();
    } catch (err) {
      this.themeDirty = true;
      this.onSaveError(err);
    }
  }

  private afterSave(): void {
    if (this.retryTimer) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
    this.saveError.set(null);
    this.saveStatus.set(this.contentDirty || this.themeDirty ? 'dirty' : 'saved');
  }

  /** FR3-6: при потере соединения повторяем попытку каждые 5 секунд и при восстановлении сети. */
  private onSaveError(err: unknown): void {
    const { message } = readApiError(err);
    const offline = !navigator.onLine || message === 'Не удалось связаться с сервером';
    this.saveStatus.set(offline ? 'offline' : 'error');
    this.saveError.set(offline ? 'Нет соединения — изменения сохранены в браузере' : message);
    this.retryTimer ??= setInterval(() => void this.flush(), 5000);
  }
}
