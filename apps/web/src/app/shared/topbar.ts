import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { User } from '../core/api.types';

/**
 * Верхняя панель кабинета. Переиспользуемый компонент:
 * - input()  — данные приходят от родителя: <app-topbar [user]="u" />
 * - output() — событие уходит родителю: <app-topbar (logout)="logout()" />
 * Сам компонент ничего не знает о сервисах — так его проще переиспользовать и тестировать.
 */
@Component({
  selector: 'app-topbar',
  imports: [RouterLink],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/"><span class="brand-mark" aria-hidden="true">▦</span> SiteBlocks</a>
      <div class="topbar-right">
        <a class="plan-badge" routerLink="/billing">Тариф «{{ user().plan.name }}»</a>
        <span class="muted">{{ user().name || user().email }}</span>
        <button class="btn btn-ghost" type="button" (click)="logout.emit()">Выйти</button>
      </div>
    </header>
  `,
  styles: `
    .brand { color: inherit; text-decoration: none; }
    .plan-badge { text-decoration: none; }
  `,
})
export class Topbar {
  readonly user = input.required<User>();
  readonly logout = output<void>();
}
