import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { DEFAULT_THEME, normalizeTheme, renderBlocks, themeVars, type Block, type SiteTheme } from '@siteblocks/blocks';
import { SiteCssService } from './site-css.service';

/**
 * Уменьшенная копия сайта (миниатюра шаблона или сайта в списке).
 * Сайт рендерится в ширину 1200px, а затем уменьшается CSS-трансформацией scale.
 */
@Component({
  selector: 'app-site-preview',
  template: `
    <div class="frame" [style.height.px]="height()">
      <div class="sb-site inner" [style]="vars()" [style.transform]="'scale(' + scale() + ')'" [innerHTML]="html()"></div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .frame { position: relative; overflow: hidden; pointer-events: none; background: #fff; }
    .inner { width: 1200px; transform-origin: top left; position: absolute; top: 0; left: 0; }
  `,
})
export class SitePreview {
  private readonly sanitizer = inject(DomSanitizer);

  readonly blocks = input.required<Block[]>();
  readonly theme = input<Partial<SiteTheme> | null>(null);
  /** ширина миниатюры в пикселях */
  readonly width = input(320);
  readonly height = input(200);

  protected readonly scale = computed(() => this.width() / 1200);
  protected readonly vars = computed(() => themeVars(normalizeTheme({ ...DEFAULT_THEME, ...this.theme() })));

  /**
   * HTML генерирует наш собственный рендерер, который экранирует весь пользовательский текст
   * и фильтрует адреса ссылок (packages/blocks/src/html.ts). Поэтому встроенную очистку Angular
   * можно отключить — иначе она удалила бы атрибуты style, нужные блокам.
   */
  protected readonly html = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(renderBlocks(this.blocks(), { mode: 'publish', siteName: '' })),
  );

  constructor() {
    inject(SiteCssService).ensure();
  }
}
