import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface DomainInfo {
  id: string;
  hostname: string;
  dnsStatus: 'pending' | 'verified' | 'failed';
  sslStatus: 'none' | 'issuing' | 'active' | 'failed';
  sslExpiresAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  sslSimulated: boolean;
  instructions: { txt: { name: string; value: string }; target: { type: string; name: string; value: string } };
}

export interface PlanInfo {
  code: 'start' | 'business' | 'pro';
  name: string;
  priceMonth: number;
  priceYear: number;
  maxSites: number | null;
  customDomain: boolean;
  exportAllowed: boolean;
}

export interface BillingOverview {
  plan: { code: string; name: string };
  expiresAt: string | null;
  providerMode?: 'mock' | 'yookassa';
  payments: { id: string; amount: number; status: string; plan: string; paidAt: string | null; createdAt: string }[];
}

export interface OrderMeta {
  provider: 'mock' | 'yookassa' | 'yoomoney';
  amountRub: number;
  providerPaymentId?: string;
  refundId?: string;
  status: string;
}

export interface Submission {
  id: string;
  createdAt: string;
  page: string;
  formBlockId: string;
  data: Record<string, string>;
  meta?: OrderMeta;
}

/** Домены (UC-7), тарифы и оплата (UC-8), заявки (UC-11). */
@Injectable({ providedIn: 'root' })
export class AccountApi {
  private readonly http = inject(HttpClient);

  // ---------------------------------------------------------------- домены
  domains(siteId: string): Promise<DomainInfo[]> {
    return firstValueFrom(this.http.get<{ domains: DomainInfo[] }>(`/api/sites/${siteId}/domains`)).then((r) => r.domains);
  }
  addDomain(siteId: string, hostname: string): Promise<DomainInfo> {
    return firstValueFrom(this.http.post<{ domain: DomainInfo }>(`/api/sites/${siteId}/domains`, { hostname })).then((r) => r.domain);
  }
  checkDomain(domainId: string): Promise<{ verified: boolean; domain: DomainInfo }> {
    return firstValueFrom(this.http.post<{ verified: boolean; domain: DomainInfo }>(`/api/domains/${domainId}/check`, {}));
  }
  removeDomain(domainId: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/domains/${domainId}`)).then(() => undefined);
  }

  // ---------------------------------------------------------------- тарифы
  plans(): Promise<PlanInfo[]> {
    return firstValueFrom(this.http.get<{ plans: PlanInfo[] }>('/api/billing/plans')).then((r) => r.plans);
  }
  billing(): Promise<BillingOverview> {
    return firstValueFrom(this.http.get<BillingOverview>('/api/billing'));
  }
  checkout(
    plan: 'business' | 'pro',
    months: 1 | 12,
  ): Promise<{ paymentId: string; amount: number; confirmationUrl: string; providerMode?: 'mock' | 'yookassa' }> {
    return firstValueFrom(
      this.http.post<{ paymentId: string; amount: number; confirmationUrl: string; providerMode?: 'mock' | 'yookassa' }>(
        '/api/billing/checkout',
        { plan, months },
      ),
    );
  }
  payment(
    paymentId: string,
  ): Promise<{ id: string; amount: number; status: string; plan: string; expiresAt: string | null; providerMode?: 'mock' | 'yookassa' }> {
    return firstValueFrom(
      this.http.get<{
        payment: { id: string; amount: number; status: string; plan: string; expiresAt: string | null; providerMode?: 'mock' | 'yookassa' };
      }>(`/api/billing/payments/${paymentId}`),
    ).then((r) => r.payment);
  }
  syncPayment(paymentId: string): Promise<{ status: string }> {
    return firstValueFrom(this.http.post<{ status: string }>(`/api/billing/payments/${paymentId}/sync`, {}));
  }
  confirmPayment(paymentId: string, success: boolean): Promise<{ status: string }> {
    return firstValueFrom(this.http.post<{ status: string }>(`/api/billing/payments/${paymentId}/confirm`, { success }));
  }
  downgrade(): Promise<void> {
    return firstValueFrom(this.http.post('/api/billing/downgrade', {})).then(() => undefined);
  }

  // ---------------------------------------------------------------- заявки и заказы
  submissions(siteId: string, filter: { from?: string; to?: string }): Promise<Submission[]> {
    let params = new HttpParams();
    if (filter.from) params = params.set('from', filter.from);
    if (filter.to) params = params.set('to', `${filter.to}T23:59:59`);
    return firstValueFrom(this.http.get<{ submissions: Submission[] }>(`/api/sites/${siteId}/submissions`, { params })).then(
      (r) => r.submissions,
    );
  }
  syncOrder(siteId: string, orderId: string): Promise<{ status: string; changed: boolean }> {
    return firstValueFrom(this.http.post<{ status: string; changed: boolean }>(`/api/sites/${siteId}/orders/${orderId}/sync`, {}));
  }
  confirmOrder(siteId: string, orderId: string): Promise<{ status: string }> {
    return firstValueFrom(this.http.post<{ status: string }>(`/api/sites/${siteId}/orders/${orderId}/confirm`, {}));
  }
  refundOrder(siteId: string, orderId: string): Promise<{ status: string; refundId: string }> {
    return firstValueFrom(this.http.post<{ status: string; refundId: string }>(`/api/sites/${siteId}/orders/${orderId}/refund`, {}));
  }
  submissionsCsvUrl(siteId: string, filter: { from?: string; to?: string }): string {
    const q = new URLSearchParams();
    if (filter.from) q.set('from', filter.from);
    if (filter.to) q.set('to', `${filter.to}T23:59:59`);
    return `/api/sites/${siteId}/submissions.csv${q.size ? `?${q}` : ''}`;
  }
}
