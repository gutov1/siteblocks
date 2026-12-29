import { CdkDrag, CdkDragPlaceholder, CdkDragPreview, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal } from '@angular/core';
import { BLOCKS, CATEGORIES, type BlockCategory } from '@siteblocks/blocks';
import { EditorStore } from './editor-store';

const ICONS: Record<string, string> = {
  header: '▤', header_centered: '▥',
  hero: '▣', hero_split: '◧', cta: '★', banner_promo: '🏷',
  text: '¶', about_split: '◨', features: '▦', stats: '№', steps: '①', prices: '₽', testimonials: '❝', faq: '?', team: '☺', partners: '◈',
  catalog: '🛍', product_card: '📦', product_list: '☰', pricing_plans: '💳', cart_banner: '🛒',
  image: '▨', gallery: '▩', portfolio_cards: '❖', video_embed: '▶',
  form: '✎', form_inline: '✉',
  contacts: '☎', contacts_map: '📍',
  footer: '▁', footer_columns: '▚',
};

/**
 * Панель «Библиотека блоков» в стиле Tilda Publishing:
 * - Категории блоков (Обложка, Магазин, Контент, Формы, Подвал...);
 * - Карточки блоков с кодами (CR01, ST350, BF502N), описаниями и визуальными миниатюрами;
 * - Добавление кликом или перетаскиванием (cdkDrag) на холст.
 */
@Component({
  selector: 'app-block-palette',
  imports: [CdkDropList, CdkDrag, CdkDragPreview, CdkDragPlaceholder],
  template: `
    <div class="tilda-palette-head">
      <div class="tilda-palette-title">
        <span>Библиотека блоков</span>
        @if (store.libraryOpen()) {
          <button class="tilda-close-btn" type="button" (click)="store.closeLibrary()" title="Закрыть">✕</button>
        }
      </div>
      <div class="search-wrap">
        <input class="search" type="search" placeholder="Поиск блока..." [value]="query()" (input)="query.set($any($event.target).value)" />
      </div>
      <div class="cat-chips" role="tablist">
        <button type="button" class="chip" [class.active]="activeCat() === 'all'" (click)="activeCat.set('all')">Все</button>
        @for (c of categories; track c.id) {
          <button type="button" class="chip" [class.active]="activeCat() === c.id" (click)="activeCat.set(c.id)">{{ c.title }}</button>
        }
      </div>
    </div>

    <div
      cdkDropList
      id="palette"
      class="palette"
      [cdkDropListConnectedTo]="['canvas']"
      [cdkDropListSortingDisabled]="true"
      [cdkDropListEnterPredicate]="noEnter"
    >
      @for (group of groups(); track group.id) {
        <div class="group-title">{{ group.title }}</div>
        @for (def of group.blocks; track def.type) {
          <div
            class="item tilda-card"
            cdkDrag
            [cdkDragData]="def.type"
            (cdkDragStarted)="onDragStarted()"
            (cdkDragEnded)="onDragEnded()"
            (click)="onClick(def.type)"
            [title]="def.description"
          >
            <div class="card-head">
              <span class="card-code">{{ def.code ?? code(def.type) }}</span>
              <span class="card-name">{{ def.title }}</span>
            </div>

            <!-- Визуальный макет блока в стиле карточек Tilda -->
            <div class="card-mockup" [attr.data-type]="def.type" aria-hidden="true">
              @switch (def.type) {
                @case ('header') {
                  <div class="mockup-header"><span class="m-dot"></span><span class="m-line"></span><span class="m-btn"></span></div>
                }
                @case ('header_centered') {
                  <div class="mockup-header"><span class="m-line" style="width:26%"></span><span class="m-dot"></span><span class="m-btn"></span></div>
                }
                @case ('hero') {
                  <div class="mockup-hero"><div class="m-h-title"></div><div class="m-h-sub"></div><div class="m-h-btn"></div></div>
                }
                @case ('hero_split') {
                  <div class="mockup-catalog"><div class="m-d-lines"><div class="m-h-title" style="width:90%"></div><div class="m-h-btn"></div></div><div class="m-img" style="width:44%;height:42px;margin:0"></div></div>
                }
                @case ('catalog') {
                  <div class="mockup-catalog"><div class="m-prod"><div class="m-img"></div><div class="m-plus">+</div></div><div class="m-prod"><div class="m-img"></div><div class="m-plus">+</div></div></div>
                }
                @case ('product_card') {
                  <div class="mockup-catalog"><div class="m-img" style="width:45%;height:44px;margin:0"></div><div class="m-d-lines"><div class="m-d-line"></div><div class="m-p-r"></div><div class="m-h-btn"></div></div></div>
                }
                @case ('product_list') {
                  <div class="mockup-prices"><div class="m-p-row"><span class="m-p-l"></span><span class="m-plus" style="position:static">+</span></div><div class="m-p-row"><span class="m-p-l"></span><span class="m-plus" style="position:static">+</span></div></div>
                }
                @case ('pricing_plans') {
                  <div class="mockup-cols"><div class="m-col"><div class="m-p-r"></div><div class="m-txt"></div></div><div class="m-col" style="border-color:#fa8669"><div class="m-p-r"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-p-r"></div><div class="m-txt"></div></div></div>
                }
                @case ('features') {
                  <div class="mockup-cols"><div class="m-col"><div class="m-ico"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-ico"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-ico"></div><div class="m-txt"></div></div></div>
                }
                @case ('stats') {
                  <div class="mockup-cols"><div class="m-col"><div class="m-p-r"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-p-r"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-p-r"></div><div class="m-txt"></div></div></div>
                }
                @case ('prices') {
                  <div class="mockup-prices"><div class="m-p-row"><span class="m-p-l"></span><span class="m-p-r"></span></div><div class="m-p-row"><span class="m-p-l"></span><span class="m-p-r"></span></div></div>
                }
                @case ('form') {
                  <div class="mockup-form"><div class="m-f-inp"></div><div class="m-f-inp"></div><div class="m-f-btn"></div></div>
                }
                @case ('form_inline') {
                  <div class="mockup-header" style="gap:4px"><span class="m-f-inp" style="flex:1"></span><span class="m-f-inp" style="flex:1"></span><span class="m-btn"></span></div>
                }
                @case ('gallery') {
                  <div class="mockup-gallery"><div class="m-g-box"></div><div class="m-g-box"></div><div class="m-g-box"></div><div class="m-g-box"></div></div>
                }
                @case ('portfolio_cards') {
                  <div class="mockup-cols"><div class="m-col"><div class="m-img" style="height:22px;margin:0"></div><div class="m-txt"></div></div><div class="m-col"><div class="m-img" style="height:22px;margin:0"></div><div class="m-txt"></div></div></div>
                }
                @default {
                  <div class="mockup-default"><span class="icon">{{ icon(def.type) }}</span><div class="m-d-lines"><div class="m-d-line"></div><div class="m-d-line short"></div></div></div>
                }
              }
            </div>

            <p class="desc">{{ def.description }}</p>

            <div *cdkDragPreview class="drag-chip">
              <span class="card-code">{{ def.code ?? code(def.type) }}</span> {{ def.title }}
            </div>
            <div *cdkDragPlaceholder class="drop-ph"><span>{{ def.title }}</span></div>
          </div>
        }
      }
    </div>
  `,
  styleUrl: './block-palette.css',
})
export class BlockPalette {
  protected readonly store = inject(EditorStore);
  protected readonly query = signal('');
  protected readonly activeCat = signal<string>('all');
  protected readonly categories = CATEGORIES;

  protected readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    const cat = this.activeCat();
    const visibleCategories = cat === 'all' ? CATEGORIES : CATEGORIES.filter((c) => c.id === cat);

    return visibleCategories
      .map((c) => ({
        ...c,
        blocks: BLOCKS.filter((b) => {
          const inThisCategory = b.category === c.id;
          const matchQuery = !q || `${b.title} ${b.description} ${b.code ?? ''}`.toLowerCase().includes(q);
          return inThisCategory && matchQuery;
        }),
      }))
      .filter((g) => g.blocks.length > 0);
  });

  protected readonly noEnter = () => false;

  protected icon(type: string): string {
    return ICONS[type] ?? '▢';
  }

  protected code(type: string): string {
    return BLOCKS.find((b) => b.type === type)?.code ?? type.toUpperCase();
  }

  private wasDragging = false;

  protected onDragStarted(): void {
    this.wasDragging = true;
    this.store.dragging.set(true);
  }

  protected onDragEnded(): void {
    this.store.dragging.set(false);
    setTimeout(() => {
      this.wasDragging = false;
    }, 150);
  }

  protected onClick(type: string): void {
    if (this.wasDragging) return;
    this.add(type);
  }

  protected add(type: string): void {
    const idx = this.store.libraryOpen() ? this.store.libraryIndex() : this.store.blocks().length;
    this.store.insertBlock(type, idx);
    this.store.closeLibrary();
  }
}
