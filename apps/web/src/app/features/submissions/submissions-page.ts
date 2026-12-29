import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccountApi, type Submission } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';
import { Topbar } from '../../shared/topbar';

/** UC-11: заказы и заявки с сайта, фильтр по периоду (FR11-1) и выгрузка в CSV (FR11-2). */
@Component({
  selector: 'app-submissions-page',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, Topbar],
  template: `
    @if (user(); as u) {
      <div class="app-shell">
        <app-topbar [user]="u" (logout)="logout()" />
        <main class="content">
          <a class="back" routerLink="/">← Мои сайты</a>
          <div class="page-head">
            <div>
              <h1>Заказы и заявки</h1>
              <p class="muted head-sub">Онлайн-заказы товаров, оплаты и заявки посетителей сайта</p>
            </div>
            <a class="btn btn-ghost" [href]="csvUrl()">⬇ Выгрузить в CSV</a>
          </div>

          @if (items(); as list) {
            <div class="stats-grid">
              <div class="stat-card stat-revenue">
                <div class="stat-label">Выручка от онлайн-оплат</div>
                <div class="stat-value">{{ stats().revenue | number: '1.0-0' }} ₽</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Оплаченных заказов</div>
                <div class="stat-value">{{ stats().paidOrders }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Всего обращений</div>
                <div class="stat-value">{{ stats().total }}</div>
              </div>
            </div>
          }

          <form class="filters" (submit)="$event.preventDefault(); load()">
            <label>С <input type="date" [(ngModel)]="from" name="from" /></label>
            <label>По <input type="date" [(ngModel)]="to" name="to" /></label>
            <button class="btn btn-primary" type="submit">Показать</button>
          </form>

          @if (error()) {
            <div class="form-error">{{ error() }}</div>
          }

          @if (items(); as list) {
            @if (list.length) {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Страница</th>
                      @for (c of columns(); track c) {
                        <th>{{ c }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of list; track s.id) {
                      <tr>
                        <td class="nowrap">{{ s.createdAt | date: 'dd.MM.yyyy HH:mm' }}</td>
                        <td>{{ s.page }}</td>
                        @for (c of columns(); track c) {
                          <td>
                            @if (c === 'Статус') {
                              <span
                                class="status-badge"
                                [class.paid]="s.data[c] === 'Оплачено'"
                                [class.pending]="s.data[c] === 'Ожидает оплаты'"
                              >
                                {{ s.data[c] === 'Оплачено' ? '✓ Оплачено' : s.data[c] }}
                              </span>
                            } @else if (c === 'Сумма' && s.data[c]) {
                              <strong class="price-val">{{ s.data[c] }}</strong>
                            } @else {
                              {{ s.data[c] || '—' }}
                            }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="muted small">Показано записей: {{ list.length }}. Данные хранятся 12 месяцев.</p>
            } @else {
              <div class="empty-state">
                <div class="empty-icon" aria-hidden="true">🛍</div>
                <h2>Заказов и заявок пока нет</h2>
                <p class="muted">Опубликуйте сайт с витриной товаров или формой заявки — заказы покупателей и онлайн-оплаты появятся здесь.</p>
                <a class="btn btn-primary" [routerLink]="['/sites', siteId(), 'edit']">Открыть редактор</a>
              </div>
            }
          }
        </main>
      </div>
    }
  `,
  styles: `
    .head-sub { margin: 4px 0 0; font-size: 14px; }
    .back { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 16px; text-decoration: none; font-weight: 600; font-size: 14px; color: var(--muted); }
    .back:hover { color: var(--primary); }
    .page-head .btn, .empty-state .btn { text-decoration: none; }

    .stats-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 24px;
    }
    .stat-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
      padding: 18px 22px; box-shadow: var(--shadow-sm);
    }
    .stat-revenue {
      border-color: rgba(16, 185, 129, 0.3); background: linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%);
    }
    .stat-label { font-size: 13px; font-weight: 600; color: var(--muted); margin-bottom: 6px; }
    .stat-value { font-size: 24px; font-weight: 800; color: var(--text); }
    .stat-revenue .stat-value { color: #059669; }

    .filters { display: flex; gap: 14px; align-items: center; margin-bottom: 20px; flex-wrap: wrap; font-size: 14px; font-weight: 500; }
    .filters input { margin-left: 6px; padding: 7px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); font: inherit; background: var(--surface); }
    .filters input:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px rgba(7, 115, 242, 0.12); }
    
    .table-wrap { overflow: auto; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { text-align: left; padding: 12px 14px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { background: #fafbfc; font-weight: 600; color: var(--muted); font-size: 13px; }
    tbody tr:hover { background: #fbfcfe; }
    .nowrap { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .small { font-size: 13px; margin-top: 10px; }

    .status-badge {
      display: inline-flex; align-items: center; font-size: 12px; font-weight: 700;
      padding: 3px 10px; border-radius: var(--radius-full); background: #f1f5f9; color: var(--muted);
    }
    .status-badge.paid {
      background: var(--success-light); color: var(--success-text); border: 1px solid rgba(16, 185, 129, 0.2);
    }
    .status-badge.pending {
      background: var(--warning-light); color: var(--warning-text); border: 1px solid rgba(245, 158, 11, 0.2);
    }
    .price-val { color: var(--primary); font-weight: 700; }
    .empty-icon { font-size: 40px; margin-bottom: 8px; }
  `,
})
export class SubmissionsPage {
  private readonly api = inject(AccountApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly siteId = input.required<string>();
  protected readonly user = this.auth.user;
  protected readonly items = signal<Submission[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected from = '';
  protected to = '';

  /** Колонки таблицы — объединение подписей полей всех заявок. */
  protected readonly columns = computed(() => [...new Set((this.items() ?? []).flatMap((s) => Object.keys(s.data)))]);

  protected readonly stats = computed(() => {
    const list = this.items() ?? [];
    let revenue = 0;
    let paidOrders = 0;
    for (const item of list) {
      if (item.data['Статус'] === 'Оплачено') {
        paidOrders++;
        const rawPrice = item.data['Сумма'] || '';
        const num = parseInt(rawPrice.replace(/\D/g, ''), 10);
        if (!isNaN(num)) revenue += num;
      }
    }
    return {
      total: list.length,
      paidOrders,
      revenue,
    };
  });

  constructor() {
    effect(() => {
      this.siteId();
      void this.load();
    });
  }

  protected csvUrl(): string {
    return this.api.submissionsCsvUrl(this.siteId(), { from: this.from, to: this.to });
  }

  protected async load(): Promise<void> {
    try {
      this.items.set(await this.api.submissions(this.siteId(), { from: this.from, to: this.to }));
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
