import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountApi } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';

/**
 * Страница статуса и подтверждения оплаты тарифа:
 * - в режиме mock позволяет подтвердить оплату или имитировать отказ банка;
 * - в режиме yookassa при возврате со шлюза автоматически проверяет статус в ЮKassa и активирует тариф.
 */
@Component({
  selector: 'app-checkout-page',
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">▦</span>
          SiteBlocks · {{ payment()?.providerMode === 'yookassa' ? 'оплата через ЮKassa' : 'тестовая оплата' }}
        </div>
        @if (payment(); as p) {
          @if (p.status === 'created') {
            <h1>Оплата тарифа «{{ p.plan }}»</h1>
            <p class="amount">{{ p.amount | number: '1.0-0' }} ₽</p>
            <p class="muted small">Подписка будет действовать до {{ p.expiresAt | date: 'dd.MM.yyyy' }}.</p>
            @if (p.providerMode === 'yookassa') {
              <div class="note">
                Ожидаем подтверждения платежа от ЮKassa. Если вы уже оплатили на странице шлюза, нажмите «Проверить статус».
              </div>
              <button class="btn btn-primary btn-block" type="button" [disabled]="busy()" (click)="sync()">
                {{ busy() ? 'Проверяем…' : 'Проверить статус оплаты' }}
              </button>
              <a class="btn btn-ghost btn-block" routerLink="/billing">Вернуться к тарифам</a>
            } @else {
              <div class="note">Это имитация платежного сервиса для демонстрации. Деньги не списываются, данные карты не нужны.</div>
              <button class="btn btn-primary btn-block" type="button" [disabled]="busy()" (click)="confirm(true)">Оплатить (тест)</button>
              <button class="btn btn-ghost btn-block" type="button" [disabled]="busy()" (click)="confirm(false)">Имитировать отказ банка</button>
            }
          } @else if (p.status === 'paid') {
            <h1>Оплата прошла ✓</h1>
            <p class="muted">Тариф «{{ p.plan }}» активирован. Копия чека отправлена на e-mail.</p>
            <a class="btn btn-primary btn-block" routerLink="/">К моим сайтам</a>
          } @else {
            <h1>Платеж отклонен</h1>
            <p class="muted">Оплата не завершена или отклонена банком. Попробуйте еще раз.</p>
            <a class="btn btn-primary btn-block" routerLink="/billing">Вернуться к тарифам</a>
          }
        } @else if (error()) {
          <p class="form-error">{{ error() }}</p>
          <a routerLink="/billing">Вернуться к тарифам</a>
        } @else {
          <p class="muted">Проверяем статус платежа…</p>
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
  protected readonly payment = signal<{
    amount: number;
    status: string;
    plan: string;
    expiresAt: string | null;
    providerMode?: 'mock' | 'yookassa';
  } | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      void this.load(this.paymentId());
    });
  }

  private async load(id: string): Promise<void> {
    try {
      const p = await this.api.payment(id);
      this.payment.set(p);
      if (p.status === 'paid') await this.auth.refresh();
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }

  protected async sync(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const { status } = await this.api.syncPayment(this.paymentId());
      this.payment.update((p) => (p ? { ...p, status } : p));
      if (status === 'paid') await this.auth.refresh();
    } catch (err) {
      this.error.set(readApiError(err).message);
    } finally {
      this.busy.set(false);
    }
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
