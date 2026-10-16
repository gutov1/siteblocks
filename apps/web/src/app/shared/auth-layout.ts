import { Component, input } from '@angular/core';

/**
 * Общая рамка для страниц входа и регистрации.
 * input() — входной параметр компонента (аналог @Input), читается как сигнал: title().
 * <ng-content /> — проекция содержимого: сюда Angular вставляет разметку,
 * которую родитель написал между тегами <app-auth-layout>...</app-auth-layout>.
 */
@Component({
  selector: 'app-auth-layout',
  template: `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="brand"><span class="brand-mark" aria-hidden="true">▦</span> SiteBlocks</div>
        <h1>{{ title() }}</h1>
        <p class="muted">{{ subtitle() }}</p>
        <ng-content />
      </div>
    </div>
  `,
})
export class AuthLayout {
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
