import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccountApi, type Submission } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';
import { Topbar } from '../../shared/topbar';

/** UC-11: заявки с сайта, фильтр по периоду (FR11-1) и выгрузка в CSV (FR11-2). */
@Component({
  selector: 'app-submissions-page',
  imports: [DatePipe, FormsModule, RouterLink, Topbar],
  template: `
    @if (user(); as u) {
      <div class="app-shell">
        <app-topbar [user]="u" (logout)="logout()" />
        <main class="content">
          <a class="back" routerLink="/">← Мои сайты</a>
          <div class="page-head">
            <h1>Заявки с сайта</h1>
            <a class="btn btn-ghost" [href]="csvUrl()">⬇ Выгрузить в CSV</a>
          </div>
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
                          <td>{{ s.data[c] || '—' }}</td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="muted small">Показано заявок: {{ list.length }}. Заявки хранятся 12 месяцев.</p>
            } @else {
              <div class="empty-state">
                <h2>Заявок пока нет</h2>
                <p class="muted">Добавьте на сайт блок «Форма заявки» и опубликуйте его — заявки посетителей появятся здесь.</p>
                <a class="btn btn-primary" [routerLink]="['/sites', siteId(), 'edit']">Открыть редактор</a>
              </div>
            }
          }
        </main>
      </div>
    }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 12px; text-decoration: none; }
    .page-head .btn, .empty-state .btn { text-decoration: none; }
    .filters { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; font-size: 14px; }
    .filters input { margin-left: 6px; padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px; font: inherit; }
    .table-wrap { overflow: auto; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: #f8f9fb; font-weight: 600; }
    .nowrap { white-space: nowrap; }
    .small { font-size: 13px; }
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

  /** Колонки таблицы — объединение подписей полей всех заявок (у форм могут быть разные поля). */
  protected readonly columns = computed(() => [...new Set((this.items() ?? []).flatMap((s) => Object.keys(s.data)))]);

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
