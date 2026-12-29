import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccountApi, type Submission } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';
import { Topbar } from '../../shared/topbar';

/** UC-11: заказы и заявки с сайта, фильтр по периоду (FR11-1), выгрузка в CSV (FR11-2) и управление оплатами. */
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
              <p class="muted head-sub">Онлайн-заказы товаров, оплаты через ЮKassa / ЮMoney и заявки посетителей сайта</p>
            </div>
            <div class="head-actions">
              <a class="btn btn-ghost" [routerLink]="['/sites', siteId(), 'settings']">⚙ Настройки оплаты</a>
              <a class="btn btn-ghost" [href]="csvUrl()">⬇ Выгрузить в CSV</a>
            </div>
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

          @if (notice(); as n) {
            <div class="notice" [class.ok]="n.ok" role="status">{{ n.text }}</div>
          }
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
                      @if (hasOrders()) {
                        <th>Действия</th>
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
                                [class.canceled]="s.data[c] === 'Отменено'"
                                [class.refunded]="s.data[c] === 'Возврат'"
                              >
                                {{
                                  s.data[c] === 'Оплачено'
                                    ? '✓ Оплачено'
                                    : s.data[c] === 'Возврат'
                                      ? '↩ Возврат'
                                      : s.data[c]
                                }}
                              </span>
                            } @else if (c === 'Сумма' && s.data[c]) {
                              <strong class="price-val">{{ s.data[c] }}</strong>
                            } @else if (c === 'ID платежа' || c === 'ID возврата') {
                              @if (s.data[c]) {
                                <code class="pay-id">{{ s.data[c] }}</code>
                              } @else {
                                —
                              }
                            } @else {
                              {{ s.data[c] || '—' }}
                            }
                          </td>
                        }
                        @if (hasOrders()) {
                          <td class="actions-cell">
                            @if (s.meta; as m) {
                              @if (m.status === 'Ожидает оплаты' && m.provider === 'yookassa') {
                                <button
                                  type="button"
                                  class="act-btn"
                                  [disabled]="busyId() === s.id"
                                  (click)="syncOrder(s)"
                                >
                                  Проверить статус
                                </button>
                              }
                              @if (m.status === 'Ожидает оплаты') {
                                <button
                                  type="button"
                                  class="act-btn act-ok"
                                  [disabled]="busyId() === s.id"
                                  (click)="confirmOrder(s)"
                                >
                                  Подтвердить оплату
                                </button>
                              }
                              @if (m.status === 'Оплачено' && m.provider === 'yookassa' && m.providerPaymentId) {
                                <button
                                  type="button"
                                  class="act-btn act-danger"
                                  [disabled]="busyId() === s.id"
                                  (click)="refundOrder(s)"
                                >
                                  Вернуть деньги
                                </button>
                              }
                            } @else {
                              —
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
    .head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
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

    .notice {
      padding: 10px 14px; border-radius: var(--radius-sm); margin-bottom: 14px; font-size: 13.5px; font-weight: 500;
      background: var(--danger-light); color: var(--danger-text); border: 1px solid rgba(239, 68, 68, 0.2);
    }
    .notice.ok { background: var(--success-light); color: var(--success-text); border-color: rgba(16, 185, 129, 0.25); }

    .table-wrap { overflow: auto; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { text-align: left; padding: 12px 14px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { background: #fafbfc; font-weight: 600; color: var(--muted); font-size: 13px; white-space: nowrap; }
    tbody tr:hover { background: #fbfcfe; }
    .nowrap { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .small { font-size: 13px; margin-top: 10px; }

    .status-badge {
      display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap;
      padding: 3px 10px; border-radius: var(--radius-full); background: #f1f5f9; color: var(--muted);
    }
    .status-badge.paid { background: var(--success-light); color: var(--success-text); border: 1px solid rgba(16, 185, 129, 0.2); }
    .status-badge.pending { background: var(--warning-light); color: var(--warning-text); border: 1px solid rgba(245, 158, 11, 0.2); }
    .status-badge.canceled { background: var(--danger-light); color: var(--danger-text); border: 1px solid rgba(239, 68, 68, 0.2); }
    .status-badge.refunded { background: #e2e8f0; color: #334155; }

    .price-val { color: var(--primary); font-weight: 700; white-space: nowrap; }
    .pay-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
    .actions-cell { white-space: nowrap; }
    .act-btn {
      padding: 5px 10px; border-radius: 6px; border: 1px solid var(--border); background: #fff;
      font: inherit; font-size: 12px; font-weight: 600; color: var(--text); cursor: pointer; margin-right: 6px;
    }
    .act-btn:hover:not(:disabled) { border-color: var(--primary); color: var(--primary); }
    .act-ok { border-color: rgba(16, 185, 129, 0.35); color: #059669; }
    .act-ok:hover:not(:disabled) { background: #ecfdf5; border-color: #10b981; color: #047857; }
    .act-danger { border-color: rgba(239, 68, 68, 0.35); color: #dc2626; }
    .act-danger:hover:not(:disabled) { background: #fef2f2; border-color: #ef4444; color: #b91c1c; }
    .act-btn:disabled { opacity: 0.5; cursor: not-allowed; }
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
  protected readonly notice = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected from = '';
  protected to = '';

  /** Колонки таблицы — объединение подписей полей всех заявок. */
  protected readonly columns = computed(() => [...new Set((this.items() ?? []).flatMap((s) => Object.keys(s.data)))]);
  protected readonly hasOrders = computed(() => (this.items() ?? []).some((s) => Boolean(s.meta)));

  protected readonly stats = computed(() => {
    const list = this.items() ?? [];
    let revenue = 0;
    let paidOrders = 0;
    for (const item of list) {
      if (item.data['Статус'] === 'Оплачено') {
        paidOrders++;
        if (item.meta && item.meta.amountRub > 0) {
          revenue += item.meta.amountRub;
        } else {
          const rawPrice = (item.data['Сумма'] || '').replace(/\s+/g, '').replace(',', '.');
          const match = rawPrice.match(/\d+(?:\.\d{1,2})?/);
          if (match) revenue += Number(match[0]);
        }
      }
    }
    return {
      total: list.length,
      paidOrders,
      revenue: Math.round(revenue),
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

  protected async syncOrder(s: Submission): Promise<void> {
    this.busyId.set(s.id);
    this.notice.set(null);
    try {
      const res = await this.api.syncOrder(this.siteId(), s.id);
      await this.load();
      this.notice.set({ ok: true, text: `Статус заказа обновлён: ${res.status}` });
    } catch (err) {
      this.notice.set({ ok: false, text: readApiError(err).message });
    } finally {
      this.busyId.set(null);
    }
  }

  protected async confirmOrder(s: Submission): Promise<void> {
    if (!confirm(`Подтвердить получение оплаты по заказу «${s.data['Товар'] || s.id.slice(0, 8)}»?`)) return;
    this.busyId.set(s.id);
    this.notice.set(null);
    try {
      await this.api.confirmOrder(this.siteId(), s.id);
      await this.load();
      this.notice.set({ ok: true, text: 'Оплата заказа подтверждена' });
    } catch (err) {
      this.notice.set({ ok: false, text: readApiError(err).message });
    } finally {
      this.busyId.set(null);
    }
  }

  protected async refundOrder(s: Submission): Promise<void> {
    if (!confirm(`Оформить реальный возврат средств через ЮKassa по заказу «${s.data['Товар'] || s.id.slice(0, 8)}» (${s.data['Сумма'] || ''})?`)) {
      return;
    }
    this.busyId.set(s.id);
    this.notice.set(null);
    try {
      const res = await this.api.refundOrder(this.siteId(), s.id);
      await this.load();
      this.notice.set({ ok: true, text: `Возврат оформлен в ЮKassa (ID: ${res.refundId})` });
    } catch (err) {
      this.notice.set({ ok: false, text: readApiError(err).message });
    } finally {
      this.busyId.set(null);
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
