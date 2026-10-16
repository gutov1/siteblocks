import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { blocksCss } from '@siteblocks/blocks';

/**
 * Подключает на страницу стили всех блоков (один <style> на все приложение).
 * Это те же стили, что попадут в опубликованный сайт, поэтому холст редактора
 * и миниатюры шаблонов выглядят ровно как готовый сайт.
 * Цвета и шрифты темы задаются CSS-переменными на конкретном контейнере .sb-site.
 */
@Injectable({ providedIn: 'root' })
export class SiteCssService {
  private readonly document = inject(DOCUMENT);
  private injected = false;

  ensure(): void {
    if (this.injected) return;
    const style = this.document.createElement('style');
    style.id = 'sb-blocks-css';
    style.textContent = blocksCss();
    this.document.head.appendChild(style);
    this.injected = true;
  }
}
