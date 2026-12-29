import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccountApi, type DomainInfo } from '../../core/account.api';
import type { SiteDetail, SitePaymentMode, SitePaymentSettings, YooKassaTestResult } from '../../core/api.types';
import { AuthService, readApiError } from '../../core/auth.service';
import { publishedSiteUrl } from '../../core/config';
import { PublishApi, type ExportJob } from '../../core/publish.api';
import { SitesApi } from '../../core/sites.api';
import { Topbar } from '../../shared/topbar';

/**
 * Настройки сайта: основное и публикация, приём оплаты (ЮKassa / ЮMoney / тест),
 * собственный домен (UC-7), экспорт кода (UC-9), уведомления о заявках (FR10-3).
 */
@Component({
  selector: 'app-site-settings-page',
  imports: [DatePipe, FormsModule, RouterLink, Topbar],
  templateUrl: './site-settings-page.html',
  styleUrl: './site-settings-page.css',
})
export class SiteSettingsPage {
  private readonly sitesApi = inject(SitesApi);
  private readonly account = inject(AccountApi);
  private readonly publishApi = inject(PublishApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly siteId = input.required<string>();

  protected readonly user = this.auth.user;
  protected readonly site = signal<SiteDetail | null>(null);
  protected readonly domains = signal<DomainInfo[]>([]);
  protected readonly message = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly busy = signal(false);

  protected name = '';
  protected newDomain = '';
  protected notifyEmail = '';
  protected notifyTelegram = '';

  // Настройки приёма онлайн-оплаты
  protected payMode: SitePaymentMode = 'platform';
  protected ykShopId = '';
  protected ykSecretKey = '';
  protected ykSendReceipt = false;
  protected ymWallet = '';
  protected ymSecret = '';
  protected readonly paymentInfo = signal<SitePaymentSettings | null>(null);
  protected readonly ykTestResult = signal<YooKassaTestResult | null>(null);
  protected readonly ykTesting = signal(false);

  protected readonly exportJob = signal<ExportJob | null>(null);
  protected readonly siteUrl = computed(() => {
    const s = this.site();
    return s ? publishedSiteUrl(s.subdomain) : '';
  });
  protected readonly ykWebhookUrl = `${window.location.origin}/api/webhooks/yookassa`;
  protected readonly ymWebhookUrl = `${window.location.origin}/api/webhooks/yoomoney`;
  protected readonly canDomain = computed(() => this.user()?.plan.customDomain ?? false);
  protected readonly canExport = computed(() => this.user()?.plan.exportAllowed ?? false);

  constructor() {
    effect(() => void this.load(this.siteId()));
  }

  private applyPaymentSettings(p?: SitePaymentSettings): void {
    if (!p) return;
    this.paymentInfo.set(p);
    this.payMode = p.mode;
    this.ykShopId = p.yookassa.shopId;
    this.ykSecretKey = '';
    this.ykSendReceipt = p.yookassa.sendReceipt;
    this.ymWallet = p.yoomoney.wallet;
    this.ymSecret = '';
  }

  private async load(id: string): Promise<void> {
    try {
      const site = await this.sitesApi.get(id);
      this.site.set(site);
      this.name = site.name;
      this.notifyEmail = site.settings.notifications?.email ?? '';
      this.notifyTelegram = site.settings.notifications?.telegramChatId ?? '';
      this.applyPaymentSettings(site.settings.payments);
      this.domains.set(await this.account.domains(id));
    } catch (err) {
      this.message.set({ ok: false, text: readApiError(err).message });
    }
  }

  private async run(action: () => Promise<unknown>, success?: string): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      await action();
      if (success) this.message.set({ ok: true, text: success });
    } catch (err) {
      this.message.set({ ok: false, text: readApiError(err).message });
    } finally {
      this.busy.set(false);
    }
  }

  // ---------------------------------------------------------------- основное
  protected saveName(): Promise<void> {
    return this.run(async () => {
      await this.sitesApi.update(this.siteId(), { name: this.name.trim() });
      this.site.update((s) => (s ? { ...s, name: this.name.trim() } : s));
    }, 'Название сохранено');
  }

  protected unpublish(): Promise<void> {
    if (!confirm('Снять сайт с публикации? Он перестанет открываться по своему адресу.')) return Promise.resolve();
    return this.run(async () => {
      await this.publishApi.unpublish(this.siteId());
      this.site.update((s) => (s ? { ...s, status: 'unpublished' } : s));
    }, 'Сайт снят с публикации');
  }

  // ---------------------------------------------------------------- онлайн-оплата
  protected savePayments(): Promise<void> {
    this.ykTestResult.set(null);
    return this.run(async () => {
      const res = await this.sitesApi.update(this.siteId(), {
        payments: {
          mode: this.payMode,
          yookassa: {
            shopId: this.ykShopId.trim(),
            ...(this.ykSecretKey.trim() ? { secretKey: this.ykSecretKey.trim() } : {}),
            sendReceipt: this.ykSendReceipt,
          },
          yoomoney: {
            wallet: this.ymWallet.trim(),
            ...(this.ymSecret.trim() ? { notificationSecret: this.ymSecret.trim() } : {}),
          },
        },
      });
      if (res.payments) this.applyPaymentSettings(res.payments);
    }, 'Настройки приёма оплаты сохранены');
  }

  protected clearYooKassaSecret(): Promise<void> {
    return this.run(async () => {
      const res = await this.sitesApi.update(this.siteId(), { payments: { yookassa: { secretKey: '' } } });
      if (res.payments) this.applyPaymentSettings(res.payments);
    }, 'Секретный ключ ЮKassa удалён');
  }

  protected clearYooMoneySecret(): Promise<void> {
    return this.run(async () => {
      const res = await this.sitesApi.update(this.siteId(), { payments: { yoomoney: { notificationSecret: '' } } });
      if (res.payments) this.applyPaymentSettings(res.payments);
    }, 'Секретное слово ЮMoney удалено');
  }

  protected async testYooKassa(usePlatform = false): Promise<void> {
    this.ykTesting.set(true);
    this.ykTestResult.set(null);
    this.message.set(null);
    try {
      const res = await this.sitesApi.testYooKassa(
        this.siteId(),
        usePlatform
          ? { usePlatform: true }
          : {
              ...(this.ykShopId.trim() ? { shopId: this.ykShopId.trim() } : {}),
              ...(this.ykSecretKey.trim() ? { secretKey: this.ykSecretKey.trim() } : {}),
            },
      );
      this.ykTestResult.set(res);
    } catch (err) {
      this.message.set({ ok: false, text: readApiError(err).message });
    } finally {
      this.ykTesting.set(false);
    }
  }

  // ---------------------------------------------------------------- домен (UC-7)
  protected addDomain(): Promise<void> {
    return this.run(async () => {
      const d = await this.account.addDomain(this.siteId(), this.newDomain);
      this.domains.update((list) => [...list, d]);
      this.newDomain = '';
    });
  }

  protected checkDomain(d: DomainInfo): Promise<void> {
    return this.run(async () => {
      const res = await this.account.checkDomain(d.id);
      this.domains.update((list) => list.map((x) => (x.id === d.id ? res.domain : x)));
      this.message.set(
        res.verified
          ? { ok: true, text: `Домен ${d.hostname} подключен. Опубликуйте сайт заново, чтобы обновить адреса в sitemap.xml.` }
          : { ok: false, text: 'DNS-запись пока не найдена. Изменения у регистратора применяются до нескольких часов — система будет проверять автоматически каждый час.' },
      );
    });
  }

  protected removeDomain(d: DomainInfo): Promise<void> {
    if (!confirm(`Отключить домен ${d.hostname}?`)) return Promise.resolve();
    return this.run(async () => {
      await this.account.removeDomain(d.id);
      this.domains.update((list) => list.filter((x) => x.id !== d.id));
    }, 'Домен отключен');
  }

  protected copy(text: string): void {
    void navigator.clipboard?.writeText(text);
    this.message.set({ ok: true, text: 'Скопировано' });
  }

  // ---------------------------------------------------------------- экспорт (UC-9)
  protected startExport(): Promise<void> {
    return this.run(async () => this.exportJob.set(await this.publishApi.startExport(this.siteId())));
  }

  // ---------------------------------------------------------------- уведомления
  protected saveNotifications(): Promise<void> {
    return this.run(
      () =>
        this.sitesApi.update(this.siteId(), {
          notifications: { email: this.notifyEmail.trim(), telegramChatId: this.notifyTelegram.trim() },
        }),
      'Настройки уведомлений сохранены',
    );
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
