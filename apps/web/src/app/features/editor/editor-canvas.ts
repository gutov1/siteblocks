import {
  CdkDrag,
  CdkDragHandle,
  CdkDragPreview,
  CdkDropList,
  type CdkDragDrop,
} from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { getBlockDef, getByPath, renderBlock, themeVars, type Block } from '@siteblocks/blocks';
import { SiteCssService } from '../../shared/site-css.service';
import { EditorStore } from './editor-store';

const DEVICE_WIDTH = { desktop: null, tablet: 768, mobile: 375 } as const;

/**
 * Холст редактора (центральная колонка).
 *
 * Блоки — элементы cdkDropList с id="canvas". Сюда можно:
 * 1) перетащить новый блок из панели блоков (другой список → событие с previousContainer !== container);
 * 2) переставить существующий блок (тот же список → previousContainer === container).
 * Перетаскивание существующего блока начинается только за ручку ⠿ (cdkDragHandle),
 * чтобы обычный клик и выделение текста внутри блока не начинали перенос.
 *
 * Место вставки вычисляется самостоятельно, а встроенная сортировка CDK отключена
 * (cdkDropListSortingDisabled). Причина: CDK во время переноса сдвигает соседние элементы
 * и рассчитывает на то, что все элементы примерно одной высоты. Блоки сайта бывают от 70 до
 * 600 пикселей, и встроенный расчет ошибается. Здесь же блоки во время переноса стоят на месте,
 * а позиция курсора сравнивается с серединами блоков — результат всегда совпадает с синей линией.
 *
 * Каждый блок отображается HTML-кодом из packages/blocks в режиме 'editor': у текстов есть
 * атрибут data-sb-field, по двойному клику текст становится редактируемым прямо на холсте (FR3-3).
 */
@Component({
  selector: 'app-editor-canvas',
  imports: [CdkDropList, CdkDrag, CdkDragHandle, CdkDragPreview, CdkScrollable],
  templateUrl: './editor-canvas.html',
  styleUrl: './editor-canvas.css',
})
export class EditorCanvas {
  protected readonly store = inject(EditorStore);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly frameWidth = computed(() => DEVICE_WIDTH[this.store.device()]);
  protected readonly vars = computed(() => {
    const theme = this.store.theme();
    return theme ? themeVars(theme) : {};
  });

  protected readonly hasCommerce = computed(() =>
    this.store.blocks().some((b) => getBlockDef(b.type)?.category === 'commerce'),
  );

  /**
   * Кэш HTML по объекту блока. Две карты (с товарами на странице и без них), чтобы
   * иконка корзины в шапке мгновенно появлялась при добавлении товарного блока.
   */
  private readonly cache = new WeakMap<Block, SafeHtml>();
  private readonly cacheCommerce = new WeakMap<Block, SafeHtml>();
  private editing: { el: HTMLElement; blockId: string; field: string; original: string } | null = null;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Позиция вставки (0…число блоков) и координата синей линии; null — курсор не над холстом. */
  private slot: number | null = null;
  protected readonly indicatorTop = signal<number | null>(null);

  constructor() {
    inject(SiteCssService).ensure();

    // Пока что-то перетаскивается (флаг ставят панель блоков и сам холст), следим за курсором.
    const onMove = (e: MouseEvent | TouchEvent) => {
      const point = 'touches' in e ? e.touches[0] : e;
      if (point) this.updateSlot(point.clientX, point.clientY);
    };
    effect(() => {
      if (this.store.dragging()) {
        document.addEventListener('mousemove', onMove, { passive: true });
        document.addEventListener('touchmove', onMove, { passive: true });
      } else {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('touchmove', onMove);
        if (untracked(() => this.indicatorTop()) !== null) {
          this.indicatorTop.set(null);
        }
      }
    }, { allowSignalWrites: true });
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('touchmove', onMove);
    });
  }

  /** Блоки холста в порядке на экране. Заглушка CDK стоит на месте переносимого блока и считается его позицией. */
  private blockElements(): HTMLElement[] {
    const list = this.host.nativeElement.querySelector('#canvas');
    return list ? [...list.querySelectorAll<HTMLElement>(':scope > .cv-block')].filter((el) => el.offsetHeight > 0) : [];
  }

  private updateSlot(x: number, y: number): void {
    const wrap = this.host.nativeElement.querySelector<HTMLElement>('.list-wrap');
    if (!wrap) return;
    const area = wrap.getBoundingClientRect();
    if (x < area.left || x > area.right || y < area.top - 40 || y > area.bottom + 40) {
      this.slot = null;
      this.indicatorTop.set(null);
      return;
    }
    const rects = this.blockElements().map((el) => el.getBoundingClientRect());
    const slot = rects.filter((r) => r.top + r.height / 2 < y).length;
    this.slot = slot;
    const line = slot < rects.length ? rects[slot]!.top : (rects.at(-1)?.bottom ?? area.top);
    this.indicatorTop.set(line - area.top);
  }

  protected html(block: Block): SafeHtml {
    const hasCommerce = this.hasCommerce();
    const map = hasCommerce ? this.cacheCommerce : this.cache;
    let html = map.get(block);
    if (!html) {
      const raw = renderBlock(block, {
        mode: 'editor',
        siteName: this.store.site()?.name ?? '',
        siteId: this.store.site()?.id,
        hasCommerce,
      });
      // HTML создан нашим рендерером с экранированием (см. site-preview.ts) — встроенная очистка не нужна
      html = this.sanitizer.bypassSecurityTrustHtml(raw);
      map.set(block, html);
    }
    return html;
  }

  protected code(block: Block): string {
    return block.code ?? getBlockDef(block.type)?.code ?? block.type.toUpperCase();
  }

  protected title(block: Block): string {
    return getBlockDef(block.type)?.title ?? block.type;
  }

  protected openSettings(block: Block): void {
    this.store.openBlockEdit(block.id, 'settings');
  }

  protected openContent(block: Block): void {
    this.store.openBlockEdit(block.id, 'content');
  }

  protected addBlockAt(index: number): void {
    this.store.openLibrary(index);
  }

  protected onDrop(event: CdkDragDrop<Block[], unknown, string>): void {
    this.updateSlot(event.dropPoint.x, event.dropPoint.y);
    const slot = this.slot;
    this.store.dragging.set(false);
    if (slot === null) return;
    if (event.previousContainer === event.container) {
      // блок убирается со своего места, поэтому позиции после него смещаются на одну
      const from = event.previousIndex;
      this.store.moveBlock(from, slot > from ? slot - 1 : slot);
    } else {
      this.store.insertBlock(event.item.data, slot);
    }
  }

  // ---------------------------------------------------------------- выделение и редактирование текста
  protected onContentClick(event: MouseEvent, block: Block): void {
    const target = event.target as HTMLElement;
    // ссылки, кнопки и формы на холсте не должны срабатывать
    if (target.closest('a, button, form, summary')) event.preventDefault();
    this.store.selectedId.set(block.id);

    const el = target.closest<HTMLElement>('[data-sb-field]');
    if (el && !this.editing) {
      this.startEditing(el, block);
    }
  }

  private startEditing(el: HTMLElement, block: Block): void {
    const field = el.dataset['sbField'];
    if (!field) return;
    this.editing = { el, blockId: block.id, field, original: el.innerText };
    el.setAttribute('contenteditable', 'plaintext-only');
    el.classList.add('sb-editing');
    el.focus();
    el.addEventListener('blur', this.finishEditing, { once: true });
    el.addEventListener('keydown', this.onEditKeydown);
  }

  protected onContentDblClick(event: MouseEvent, block: Block): void {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-sb-field]');
    if (!el) return;
    if (!this.editing) this.startEditing(el, block);
    document.getSelection()?.selectAllChildren(el);
  }

  private readonly onEditKeydown = (e: KeyboardEvent): void => {
    if (!this.editing) return;
    e.stopPropagation(); // горячие клавиши редактора не должны срабатывать во время ввода
    const multiline = ['textarea'].includes(this.fieldKind(this.editing.blockId, this.editing.field));
    if (e.key === 'Escape') {
      this.editing.el.innerText = this.editing.original;
      this.editing.el.blur();
    } else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      this.editing.el.blur();
    }
  };

  private readonly finishEditing = (): void => {
    const editing = this.editing;
    if (!editing) return;
    this.editing = null;
    editing.el.removeAttribute('contenteditable');
    editing.el.classList.remove('sb-editing');
    editing.el.removeEventListener('keydown', this.onEditKeydown);
    const value = editing.el.innerText.replace(/\n{3,}/g, '\n\n').trimEnd();
    if (value !== editing.original) this.store.updateField(editing.blockId, editing.field, value);
  };

  /** Тип поля по пути (items.0.text → поле text элемента списка items). */
  private fieldKind(blockId: string, path: string): string {
    const block = this.store.blocks().find((b) => b.id === blockId);
    const def = block && getBlockDef(block.type);
    if (!def) return 'text';
    const parts = path.split('.');
    let fields = def.fields;
    let kind = 'text';
    for (const part of parts) {
      if (/^\d+$/.test(part)) continue;
      const f = fields.find((x) => x.key === part);
      if (!f) break;
      kind = f.kind;
      fields = f.itemFields ?? [];
    }
    return kind;
  }

  protected hasValue(block: Block, path: string): boolean {
    return Boolean(getByPath(block.props, path));
  }
}
