import { Component, input } from '@angular/core';

/**
 * Общая рамка для страниц входа и регистрации в стиле Craftum.
 */
@Component({
  selector: 'app-auth-layout',
  template: `
    <div class="auth-screen">
      <div class="ambient-glow glow-1" aria-hidden="true"></div>
      <div class="ambient-glow glow-2" aria-hidden="true"></div>

      <div class="auth-card">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.9" />
              <rect x="13" y="3" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.6" />
              <rect x="3" y="13" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.6" />
              <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" />
            </svg>
          </span>
          <span class="brand-name">Site<span class="brand-accent">Blocks</span></span>
        </div>
        <h1>{{ title() }}</h1>
        <p class="muted">{{ subtitle() }}</p>
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    .brand { display: inline-flex; align-items: center; gap: 10px; margin-bottom: 24px; text-decoration: none; }
    .brand-name { font-weight: 800; font-size: 21px; letter-spacing: -0.03em; color: var(--text); }
    .brand-accent { color: var(--primary); }
    .brand-mark {
      width: 36px; height: 36px; border-radius: 10px;
      background: var(--primary-gradient); color: #fff;
      display: grid; place-items: center; box-shadow: 0 4px 14px rgba(7, 115, 242, 0.35);
    }
    .ambient-glow {
      position: absolute; border-radius: 50%; filter: blur(80px); pointer-events: none; z-index: 1;
    }
    .glow-1 {
      width: 380px; height: 380px; background: rgba(7, 115, 242, 0.15);
      top: 10%; left: 15%;
    }
    .glow-2 {
      width: 440px; height: 440px; background: rgba(0, 153, 255, 0.12);
      bottom: 10%; right: 15%;
    }
  `,
})
export class AuthLayout {
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
