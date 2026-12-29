import { Component, computed, inject, signal } from '@angular/core';
import {
  FONT_STACKS,
  contrastRatio,
  getBlockDef,
  resolveProps,
  type SiteTheme,
} from '@siteblocks/blocks';
import { COLOR_PALETTES, COLOR_SWATCHES, type ColorPalette } from './color-palettes';
import { readApiError } from '../../core/auth.service';
import { SitesApi } from '../../core/sites.api';
import { EditorStore } from './editor-store';
import { FieldEditor, type FieldChange } from './field-editor';

/**
 * Правая колонка редактора.
 * - выбран блок → форма его настроек, собранная из описания полей (BlockDefinition.fields);
 * - блок не выбран → вкладки «Стиль сайта» (UC-4) и «Страница» (название, адрес, SEO — UC-14).
 */
@Component({
  selector: 'app-inspector',
  imports: [FieldEditor],
  templateUrl: './inspector.html',
  styleUrl: './inspector.css',
})
export class Inspector {
  protected readonly store = inject(EditorStore);
  private readonly api = inject(SitesApi);

  protected readonly tab = signal<'style' | 'page'>('style');
  protected readonly def = computed(() => {
    const b = this.store.selected();
    return b ? getBlockDef(b.type) : undefined;
  });
  protected readonly props = computed(() => {
    const b = this.store.selected();
    return b ? resolveProps(b) : {};
  });

  protected readonly fonts = Object.entries(FONT_STACKS).map(([value, f]) => ({ value, label: f.label }));
  protected readonly palettes = COLOR_PALETTES;
  protected readonly swatches = COLOR_SWATCHES;

  protected readonly activePaletteId = computed(() => {
    const t = this.store.theme();
    if (!t) return null;
    const match = this.palettes.find(
      (p) =>
        p.primary.toLowerCase() === (t.primary || '').toLowerCase() &&
        p.background.toLowerCase() === (t.background || '').toLowerCase() &&
        p.surface.toLowerCase() === (t.surface || '').toLowerCase(),
    );
    return match?.id ?? null;
  });

  /** FR4-3: предупреждаем, если контраст текста и фона ниже 4,5:1 (WCAG AA). */
  protected readonly contrast = computed(() => {
    const t = this.store.theme();
    if (!t || !t.text || !t.background || !t.primary) return [];
    const warnings: string[] = [];
    const textBg = contrastRatio(t.text, t.background);
    if (textBg < 4.5) warnings.push(`Текст на фоне: контраст ${textBg}:1 — меньше 4,5:1`);
    const btn = contrastRatio('#ffffff', t.primary);
    if (btn < 4.5) warnings.push(`Белый текст на основном цвете: ${btn}:1 — кнопки будет трудно читать`);
    return warnings;
  });

  protected onField(change: FieldChange): void {
    const block = this.store.selected();
    if (block) this.store.updateField(block.id, change.path, change.value);
  }

  protected setTheme<K extends keyof SiteTheme>(key: K, value: SiteTheme[K]): void {
    this.store.updateTheme({ [key]: value } as Partial<SiteTheme>);
  }

  protected applyPalette(p: ColorPalette): void {
    this.store.updateTheme({
      primary: p.primary,
      text: p.text,
      background: p.background,
      surface: p.surface,
    });
  }

  protected updateColor(key: 'primary' | 'text' | 'background' | 'surface', hex: string): void {
    let clean = hex.trim();
    if (!clean.startsWith('#')) clean = '#' + clean;
    if (/^#[0-9a-fA-F]{3,8}$/.test(clean)) {
      this.setTheme(key, clean);
    }
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  // ---------------------------------------------------------------- настройки страницы
  protected readonly pageMessage = signal<{ ok: boolean; text: string } | null>(null);

  protected async savePage(form: HTMLFormElement): Promise<void> {
    const site = this.store.site();
    const page = this.store.page();
    if (!site || !page) return;
    const data = new FormData(form);
    const patch = {
      title: String(data.get('title') ?? '').trim() || page.title,
      slug: page.slug === 'index' ? undefined : String(data.get('slug') ?? '').trim() || page.slug,
      seo: {
        title: String(data.get('seoTitle') ?? '').trim() || undefined,
        description: String(data.get('seoDescription') ?? '').trim() || undefined,
      },
    };
    try {
      await this.api.updatePage(site.id, page.id, patch);
      this.store.patchSite((s) => ({
        ...s,
        pages: s.pages.map((p) =>
          p.id === page.id ? { ...p, title: patch.title, slug: patch.slug ?? p.slug, seo: patch.seo } : p,
        ),
      }));
      this.pageMessage.set({ ok: true, text: 'Сохранено' });
    } catch (err) {
      this.pageMessage.set({ ok: false, text: readApiError(err).message });
    }
  }
}
