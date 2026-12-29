import { Component, forwardRef, inject, input, output, signal } from '@angular/core';
import type { FieldDef } from '@siteblocks/blocks';
import { readApiError } from '../../core/auth.service';
import { UploadsApi } from '../../core/uploads.api';

export interface FieldChange {
  path: string;
  value: unknown;
}

/**
 * Редактор одного поля блока. Вид элемента управления выбирается по field.kind.
 * Компонент рекурсивный: поле-список (kind = 'list') рисует для каждого элемента
 * вложенные <app-field-editor> — так один компонент обслуживает любые блоки.
 */
@Component({
  selector: 'app-field-editor',
  imports: [forwardRef(() => FieldEditor)],
  templateUrl: './field-editor.html',
  styleUrl: './field-editor.css',
})
export class FieldEditor {
  private readonly uploads = inject(UploadsApi);

  readonly field = input.required<FieldDef>();
  readonly value = input<unknown>();
  readonly path = input.required<string>();
  readonly changed = output<FieldChange>();

  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<string | null>(null);

  protected str(v: unknown): string {
    return typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v);
  }

  protected items(): Record<string, unknown>[] {
    const v = this.value();
    return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  }

  protected itemTitle(item: Record<string, unknown>, f: FieldDef, index: number): string {
    for (const key of ['name', 'title', 'label', 'q']) {
      const val = this.str(item[key]).trim();
      if (val) return val;
    }
    const firstKey = f.itemFields?.[0]?.key ?? '';
    return this.str(item[firstKey]).trim() || `Элемент ${index + 1}`;
  }

  protected emit(value: unknown, path = this.path()): void {
    this.changed.emit({ path, value });
  }

  protected inputValue(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  // ---------------------------------------------------------------- список
  protected addItem(): void {
    const blank = Object.fromEntries((this.field().itemFields ?? []).map((f) => [f.key, f.kind === 'toggle' ? false : '']));
    this.emit([...this.items(), blank]);
  }

  protected removeItem(index: number): void {
    this.emit(this.items().filter((_, i) => i !== index));
  }

  protected moveItem(index: number, delta: number): void {
    const list = [...this.items()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target]!, list[index]!];
    this.emit(list);
  }

  protected canAdd(): boolean {
    const max = this.field().maxItems;
    return max === undefined || this.items().length < max;
  }

  /** Изменение вложенного поля приходит с полным путем — просто пробрасываем наверх. */
  protected forward(change: FieldChange): void {
    this.changed.emit(change);
  }

  // ---------------------------------------------------------------- загрузка изображения
  protected async upload(e: Event): Promise<void> {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploading.set(true);
    this.uploadError.set(null);
    try {
      this.emit(await this.uploads.uploadImage(file));
    } catch (err) {
      this.uploadError.set(readApiError(err).message);
    } finally {
      this.uploading.set(false);
      (e.target as HTMLInputElement).value = '';
    }
  }
}
