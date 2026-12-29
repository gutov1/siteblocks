import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AccountApi, type BillingOverview, type PlanInfo } from '../../core/account.api';
import { AuthService, readApiError } from '../../core/auth.service';
import { Topbar } from '../../shared/topbar';

const PAYMENT_STATUS: Record<string, string> = { created: 'ожидает оплаты', paid: 'оплачен', declined: 'отклонен', refunded: 'возвращен' };

/** UC-8: тарифы, оформление подписки, история платежей. */
@Component({
  selector: 'app-billing-page',
  imports: [DatePipe, DecimalPipe, Topbar],
  templateUrl: './billing-page.html',
  styleUrl: './billing-page.css',
})
export class BillingPage {
  private readonly api = inject(AccountApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly plans = signal<PlanInfo[]>([]);
  protected readonly overview = signal<BillingOverview | null>(null);
  protected readonly months = signal<1 | 12>(12);
  protected readonly error = signal<string | null>(null);
  protected readonly status = PAYMENT_STATUS;

  constructor() {
    void Promise.all([this.api.plans(), this.api.billing()])
      .then(([plans, overview]) => {
        this.plans.set(plans);
        this.overview.set(overview);
      })
      .catch((err) => this.error.set(readApiError(err).message));
  }

  protected features(p: PlanInfo): string[] {
    return [
      p.maxSites === null ? 'Неограниченное число сайтов' : `Сайтов: до ${p.maxSites}`,
      p.code === 'start' ? 'Адрес на поддомене платформы' : 'Собственный домен и SSL',
      p.code === 'start' ? 'Базовые шаблоны' : 'Все шаблоны, включая премиум',
      p.code === 'start' ? 'Уведомления о заявках на e-mail' : 'Уведомления на e-mail и в Telegram',
      p.exportAllowed ? 'Экспорт HTML/CSS и история версий' : '',
    ].filter(Boolean);
  }

  protected async choose(p: PlanInfo): Promise<void> {
    this.error.set(null);
    if (p.code === 'start') {
      // альтернативный поток UC-8: предупреждаем о функциях, которые станут недоступны
      const ok = confirm('Перейти на бесплатный тариф «Старт»? Собственные домены, экспорт и лишние сайты станут недоступны.');
      if (!ok) return;
      await this.api.downgrade();
      await this.auth.refresh();
      this.overview.set(await this.api.billing());
      return;
    }
    try {
      const res = await this.api.checkout(p.code, this.months());
      if (/^https?:\/\//.test(res.confirmationUrl)) {
        window.location.href = res.confirmationUrl;
      } else {
        await this.router.navigateByUrl(res.confirmationUrl);
      }
    } catch (err) {
      this.error.set(readApiError(err).message);
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
