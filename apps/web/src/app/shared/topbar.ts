import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { User } from '../core/api.types';

/**
 * Верхняя панель кабинета в стиле Craftum (стеклянный хедер, аватар, стильный логотип).
 */
@Component({
  selector: 'app-topbar',
  imports: [RouterLink],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/" title="SiteBlocks — на главную">
        <span class="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.9" />
            <rect x="13" y="3" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.6" />
            <rect x="3" y="13" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.6" />
            <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" />
          </svg>
        </span>
        <span class="brand-name">Site<span class="brand-accent">Blocks</span></span>
      </a>

      <div class="topbar-right">
        <a class="plan-badge" routerLink="/billing" title="Управление тарифом">
          <span class="plan-sparkle" aria-hidden="true">✦</span>
          <span>Тариф «{{ user().plan.name }}»</span>
        </a>
        <div class="user-pill" title="{{ user().email }}">
          <div class="user-avatar" aria-hidden="true">{{ userInitial() }}</div>
          <span class="user-name">{{ user().name || user().email }}</span>
        </div>
        <button class="btn btn-ghost btn-sm" type="button" (click)="logout.emit()">Выйти</button>
      </div>
    </header>
  `,
  styles: `
    .brand { color: inherit; text-decoration: none; display: inline-flex; align-items: center; gap: 10px; }
    .brand-name { font-weight: 800; font-size: 19px; letter-spacing: -0.03em; color: var(--text); }
    .brand-accent { color: var(--primary); }
    .brand-mark {
      width: 32px; height: 32px; border-radius: 9px;
      background: var(--primary-gradient); color: #fff;
      display: grid; place-items: center; box-shadow: 0 4px 12px rgba(7, 115, 242, 0.3);
    }
    .plan-badge {
      text-decoration: none; font-size: 13px; font-weight: 600; padding: 5px 12px;
      border-radius: var(--radius-full); background: var(--primary-light); color: var(--primary);
      border: 1px solid rgba(7, 115, 242, 0.16); display: inline-flex; align-items: center; gap: 6px;
      transition: all 0.15s ease;
    }
    .plan-badge:hover {
      background: #dbeaff; border-color: rgba(7, 115, 242, 0.35); transform: translateY(-1px);
    }
    .plan-sparkle { font-size: 11px; color: var(--primary); }
    .user-pill { display: flex; align-items: center; gap: 8px; }
    .user-avatar {
      width: 28px; height: 28px; border-radius: 50%; background: #e2e8f0; color: var(--text-secondary);
      font-size: 12px; font-weight: 700; display: grid; place-items: center; user-select: none;
    }
    .user-name { font-size: 13.5px; color: var(--muted); max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .btn-sm { padding: 7px 14px; font-size: 13px; }
    @media (max-width: 768px) {
      .user-name { display: none; }
    }
  `,
})
export class Topbar {
  readonly user = input.required<User>();
  readonly logout = output<void>();

  readonly userInitial = computed(() => {
    const name = this.user().name || this.user().email;
    return (name?.charAt(0) || 'U').toUpperCase();
  });
}
