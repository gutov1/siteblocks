import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountApi } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';

/**
 * Тестовая страница оплаты. В учебной версии заменяет страницу платежного сервиса:
 * можно подтвердить оплату или имитировать отказ банка (альтернативный поток UC-8).
 * Реальные платежные данные здесь не вводятся.
 */
@Component({
  selector: 'app-checkout-page',
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="brand"><span class="brand-mark" aria-hidden="true">▦</span> SiteBlocks · тестовая оплата</div>
        @if (payment(); as p) {
          @if (p.status === 'created') {
            <h1>Оплата тарифа «{{ p.plan }}»</h1>
            <p class="amount">{{ p.amount | number: '1.0-0' }} ₽</p>
            <p class="muted small">Подписка будет действовать до {{ p.expiresAt | date: 'dd.MM.yyyy' }}.</p>
            <div class="note">Это имитация платежного сервиса для демонстрации. Деньги не списываются, данные карты не нужны.</div>
            <button class="btn btn-primary btn-block" type="button" [disabled]="busy()" (click)="confirm(true)">Оплатить (тест)</button>
            <button class="btn btn-ghost btn-block" type="button" [disabled]="busy()" (click)="confirm(false)">Имитировать отказ банка</button>
          } @else if (p.status === 'paid') {
            <h1>Оплата прошла ✓</h1>
            <p class="muted">Тариф «{{ p.plan }}» активирован. Копия чека отправлена на e-mail.</p>
            <a class="btn btn-primary btn-block" routerLink="/">К моим сайтам</a>
          } @else {
            <h1>Платеж отклонен</h1>
            <p class="muted">Банк отклонил операцию. Попробуйте еще раз.</p>
            <a class="btn btn-primary btn-block" routerLink="/billing">Вернуться к тарифам</a>
          }
        } @else if (error()) {
          <p class="form-error">{{ error() }}</p>
          <a routerLink="/billing">Вернуться к тарифам</a>
        } @else {
          <p class="muted">Загрузка…</p>
        }
      </div>
    </div>
  `,
  styles: `
    .amount { font-size: 36px; font-weight: 700; margin: 8px 0; }
    .note { background: #fff9db; color: #8a6d00; border-radius: 8px; padding: 10px 12px; font-size: 13px; margin: 12px 0; }
    .btn-block { text-decoration: none; }
  `,
})
export class CheckoutPage {
  private readonly api = inject(AccountApi);
  private readonly auth = inject(AuthService);

  readonly paymentId = input.required<string>();
  protected readonly payment = signal<{ amount: number; status: string; plan: string; expiresAt: string | null } | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.api
        .payment(this.paymentId())
        .then((p) => this.payment.set(p))
        .catch((err) => this.error.set(readApiError(err).message));
    });
  }

  protected async confirm(success: boolean): Promise<void> {
    this.busy.set(true);
    try {
      const { status } = await this.api.confirmPayment(this.paymentId(), success);
      this.payment.update((p) => (p ? { ...p, status } : p));
      if (status === 'paid') await this.auth.refresh();
    } catch (err) {
      this.error.set(readApiError(err).message);
    } finally {
      this.busy.set(false);
    }
  }
}
