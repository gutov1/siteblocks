import { CdkDrag, CdkDragPlaceholder, CdkDragPreview, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal } from '@angular/core';
import { BLOCKS, CATEGORIES } from '@siteblocks/blocks';
import { EditorStore } from './editor-store';

const ICONS: Record<string, string> = {
  header: '▤', hero: '▣', cta: '★', text: '¶', features: '▦', steps: '①', prices: '₽', testimonials: '❝',
  faq: '?', team: '☺', image: '▨', gallery: '▩', form: '✎', contacts: '☎', footer: '▁',
};

/**
 * Панель блоков (левая колонка редактора).
 *
 * Каждая карточка — cdkDrag: ее можно перетащить на холст. Сам список — cdkDropList,
 * связанный с холстом через cdkDropListConnectedTo="canvas". Сортировка внутри панели
 * отключена, а cdkDropListEnterPredicate запрещает бросать блоки обратно в панель.
 * В [cdkDragData] передается тип блока — холст по нему создаст новый блок.
 *
 * Клик по карточке тоже добавляет блок — в конец страницы (удобно на ноутбуке с тачпадом).
 */
@Component({
  selector: 'app-block-palette',
  imports: [CdkDropList, CdkDrag, CdkDragPreview, CdkDragPlaceholder],
  template: `
    <input class="search" type="search" placeholder="Поиск блока" [value]="query()" (input)="query.set($any($event.target).value)" />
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
            class="item"
            cdkDrag
            [cdkDragData]="def.type"
            (cdkDragStarted)="store.dragging.set(true)"
            (cdkDragEnded)="store.dragging.set(false)"
            (click)="add(def.type)"
            [title]="def.description"
          >
            <span class="icon" aria-hidden="true">{{ icon(def.type) }}</span>
            <span class="text">
              <span class="name">{{ def.title }}</span>
              <span class="desc">{{ def.description }}</span>
            </span>
            <div *cdkDragPreview class="drag-chip"><span class="icon">{{ icon(def.type) }}</span> {{ def.title }}</div>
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

  protected readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    return CATEGORIES.map((c) => ({
      ...c,
      blocks: BLOCKS.filter(
        (b) => b.category === c.id && (!q || `${b.title} ${b.description}`.toLowerCase().includes(q)),
      ),
    })).filter((g) => g.blocks.length);
  });

  protected readonly noEnter = () => false;

  protected icon(type: string): string {
    return ICONS[type] ?? '▢';
  }

  protected add(type: string): void {
    this.store.insertBlock(type, this.store.blocks().length);
  }
}
