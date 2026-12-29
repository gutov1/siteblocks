import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { Env } from "../env.js";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto.js";
import { HttpError } from "./errors.js";

export type SitePaymentMode = "platform" | "yookassa" | "yoomoney" | "mock";

/** Как настройки оплаты хранятся в JSONB `sites.settings.payments`. */
export interface StoredSitePayments {
  mode: SitePaymentMode;
  yookassa?: {
    shopId?: string;
    /** Зашифрованный секретный ключ (`enc:v1:...`). */
    secretKeyEnc?: string;
    sendReceipt?: boolean;
  };
  yoomoney?: {
    /** Номер кошелька ЮMoney (например, 410011234567890). */
    wallet?: string;
    /** Зашифрованное секретное слово HTTP-уведомлений (`enc:v1:...`). */
    notificationSecretEnc?: string;
  };
}

/** Безопасное представление настроек оплаты для фронтенда (без открытых секретов). */
export interface PublicSitePayments {
  mode: SitePaymentMode;
  yookassa: {
    shopId: string;
    hasSecretKey: boolean;
    secretKeyMask: string;
    sendReceipt: boolean;
  };
  yoomoney: {
    wallet: string;
    hasNotificationSecret: boolean;
    notificationSecretMask: string;
  };
  platformDefault: {
    provider: "yookassa" | "mock";
    configured: boolean;
    sendReceipt: boolean;
  };
}

export interface SitePaymentsUpdateInput {
  mode?: SitePaymentMode;
  yookassa?: {
    shopId?: string;
    /** undefined — не менять сохранённый ключ; "" — очистить; строка — сохранить новый */
    secretKey?: string;
    sendReceipt?: boolean;
  };
  yoomoney?: {
    wallet?: string;
    notificationSecret?: string;
  };
}

export type ResolvedPaymentConfig =
  | { provider: "mock" }
  | { provider: "yookassa"; shopId: string; secretKey: string; sendReceipt: boolean; source: "site" | "platform" }
  | { provider: "yoomoney"; wallet: string; notificationSecret?: string };

export function platformYooKassaConfigured(env: Env): boolean {
  return env.PAYMENTS_MODE === "yookassa" && Boolean(env.YOOKASSA_SHOP_ID && env.YOOKASSA_SECRET_KEY);
}

/** Преобразует сохранённые настройки оплаты в безопасный объект для ответа API. */
export function toPublicSitePayments(stored: StoredSitePayments | undefined, env: Env): PublicSitePayments {
  const ykPlain = decryptSecret(stored?.yookassa?.secretKeyEnc, env.JWT_SECRET);
  const ymPlain = decryptSecret(stored?.yoomoney?.notificationSecretEnc, env.JWT_SECRET);
  const configured = platformYooKassaConfigured(env);

  return {
    mode: stored?.mode ?? "platform",
    yookassa: {
      shopId: stored?.yookassa?.shopId ?? "",
      hasSecretKey: Boolean(ykPlain),
      secretKeyMask: maskSecret(ykPlain),
      sendReceipt: Boolean(stored?.yookassa?.sendReceipt),
    },
    yoomoney: {
      wallet: stored?.yoomoney?.wallet ?? "",
      hasNotificationSecret: Boolean(ymPlain),
      notificationSecretMask: maskSecret(ymPlain),
    },
    platformDefault: {
      provider: configured ? "yookassa" : "mock",
      configured,
      sendReceipt: env.YOOKASSA_SEND_RECEIPT,
    },
  };
}

/** Объединяет обновление настроек оплаты с текущими значениями, шифруя новые секреты. */
export function mergeSitePayments(
  current: StoredSitePayments | undefined,
  patch: SitePaymentsUpdateInput,
  masterSecret: string,
): StoredSitePayments {
  const next: StoredSitePayments = {
    mode: patch.mode ?? current?.mode ?? "platform",
    yookassa: { ...(current?.yookassa ?? {}) },
    yoomoney: { ...(current?.yoomoney ?? {}) },
  };

  if (patch.yookassa) {
    if (patch.yookassa.shopId !== undefined) {
      next.yookassa!.shopId = patch.yookassa.shopId.trim();
    }
    if (patch.yookassa.secretKey !== undefined) {
      const trimmed = patch.yookassa.secretKey.trim();
      next.yookassa!.secretKeyEnc = trimmed ? encryptSecret(trimmed, masterSecret) : undefined;
    }
    if (patch.yookassa.sendReceipt !== undefined) {
      next.yookassa!.sendReceipt = patch.yookassa.sendReceipt;
    }
  }

  if (patch.yoomoney) {
    if (patch.yoomoney.wallet !== undefined) {
      next.yoomoney!.wallet = patch.yoomoney.wallet.trim();
    }
    if (patch.yoomoney.notificationSecret !== undefined) {
      const trimmed = patch.yoomoney.notificationSecret.trim();
      next.yoomoney!.notificationSecretEnc = trimmed ? encryptSecret(trimmed, masterSecret) : undefined;
    }
  }

  return next;
}

/** Определяет активного платёжного провайдера и расшифрованные ключи для конкретного сайта. */
export function resolveSitePaymentConfig(stored: StoredSitePayments | undefined, env: Env): ResolvedPaymentConfig {
  const mode: SitePaymentMode = stored?.mode ?? "platform";

  if (mode === "mock") return { provider: "mock" };

  if (mode === "yookassa") {
    const shopId = stored?.yookassa?.shopId?.trim();
    const secretKey = decryptSecret(stored?.yookassa?.secretKeyEnc, env.JWT_SECRET);
    if (shopId && secretKey) {
      return {
        provider: "yookassa",
        shopId,
        secretKey,
        sendReceipt: Boolean(stored?.yookassa?.sendReceipt),
        source: "site",
      };
    }
    return { provider: "mock" };
  }

  if (mode === "yoomoney") {
    const wallet = stored?.yoomoney?.wallet?.trim();
    if (wallet) {
      return {
        provider: "yoomoney",
        wallet,
        notificationSecret: decryptSecret(stored?.yoomoney?.notificationSecretEnc, env.JWT_SECRET),
      };
    }
    return { provider: "mock" };
  }

  // mode === "platform"
  if (platformYooKassaConfigured(env)) {
    return {
      provider: "yookassa",
      shopId: env.YOOKASSA_SHOP_ID!,
      secretKey: env.YOOKASSA_SECRET_KEY!,
      sendReceipt: env.YOOKASSA_SEND_RECEIPT,
      source: "platform",
    };
  }
  return { provider: "mock" };
}

// ============================================================================
// ЮKassa API v3
// ============================================================================

export type FetchLike = typeof fetch;

export interface YooKassaCredentials {
  shopId: string;
  secretKey: string;
}

export interface YooKassaReceiptItem {
  description: string;
  quantity: string;
  amount: { value: string; currency: "RUB" };
  vat_code: number;
  payment_mode: string;
  payment_subject: string;
}

export interface YooKassaPaymentResponse {
  id: string;
  status: "pending" | "waiting_for_capture" | "succeeded" | "canceled";
  paid: boolean;
  test?: boolean;
  amount: { value: string; currency: string };
  description?: string;
  confirmation?: { type: string; confirmation_url?: string };
  payment_method?: {
    type?: string;
    title?: string;
    card?: { first6?: string; last4?: string; card_type?: string };
  };
  metadata?: Record<string, string>;
  cancellation_details?: { party?: string; reason?: string };
  created_at?: string;
}

export interface YooKassaRefundResponse {
  id: string;
  payment_id: string;
  status: "pending" | "succeeded" | "canceled";
  amount: { value: string; currency: string };
  created_at?: string;
}

export interface YooKassaMeResponse {
  account_id: string;
  status: string;
  test: boolean;
  fiscalization_enabled?: boolean;
  payment_methods?: string[];
}

export interface YooKassaClient {
  createPayment(
    creds: YooKassaCredentials,
    input: {
      amountRub: number;
      returnUrl: string;
      description: string;
      metadata: Record<string, string>;
      idempotenceKey?: string;
      receipt?: {
        customer: { phone?: string; email?: string };
        items: YooKassaReceiptItem[];
      };
    },
  ): Promise<YooKassaPaymentResponse>;
  getPayment(creds: YooKassaCredentials, paymentId: string): Promise<YooKassaPaymentResponse>;
  createRefund(
    creds: YooKassaCredentials,
    input: { paymentId: string; amountRub: number; description?: string; idempotenceKey?: string },
  ): Promise<YooKassaRefundResponse>;
  getMe(creds: YooKassaCredentials): Promise<YooKassaMeResponse>;
}

const YOOKASSA_API = "https://api.yookassa.ru/v3";

function basicAuth(creds: YooKassaCredentials): string {
  return `Basic ${Buffer.from(`${creds.shopId}:${creds.secretKey}`).toString("base64")}`;
}

async function ykRequest<T>(
  fetchFn: FetchLike,
  creds: YooKassaCredentials,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  idempotenceKey?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: basicAuth(creds),
    Accept: "application/json",
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    headers["Idempotence-Key"] = idempotenceKey ?? randomUUID();
  }

  let res: Response;
  try {
    res = await fetchFn(`${YOOKASSA_API}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (err) {
    throw new HttpError(502, `Не удалось связаться с ЮKassa: ${err instanceof Error ? err.message : String(err)}`);
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }

  if (!res.ok) {
    const desc = typeof json["description"] === "string" ? json["description"] : res.statusText || "Ошибка ЮKassa";
    const status = res.status === 401 || res.status === 403 ? 400 : 502;
    throw new HttpError(status, `ЮKassa: ${desc}`);
  }
  return json as unknown as T;
}

export function createYooKassaClient(fetchFn: FetchLike = globalThis.fetch): YooKassaClient {
  return {
    async createPayment(creds, input) {
      const payload: Record<string, unknown> = {
        amount: { value: input.amountRub.toFixed(2), currency: "RUB" },
        capture: true,
        confirmation: { type: "redirect", return_url: input.returnUrl },
        description: input.description.slice(0, 128),
        metadata: input.metadata,
      };
      if (input.receipt) {
        payload["receipt"] = input.receipt;
      }
      return ykRequest<YooKassaPaymentResponse>(fetchFn, creds, "POST", "/payments", payload, input.idempotenceKey);
    },

    async getPayment(creds, paymentId) {
      return ykRequest<YooKassaPaymentResponse>(fetchFn, creds, "GET", `/payments/${encodeURIComponent(paymentId)}`);
    },

    async createRefund(creds, input) {
      return ykRequest<YooKassaRefundResponse>(
        fetchFn,
        creds,
        "POST",
        "/refunds",
        {
          payment_id: input.paymentId,
          amount: { value: input.amountRub.toFixed(2), currency: "RUB" },
          ...(input.description ? { description: input.description.slice(0, 250) } : {}),
        },
        input.idempotenceKey,
      );
    },

    async getMe(creds) {
      return ykRequest<YooKassaMeResponse>(fetchFn, creds, "GET", "/me");
    },
  };
}

/** Приводит телефон к формату ITU-T E.164 для чека 54-ФЗ ЮKassa (например, 79005554433). */
export function normalizeReceiptPhone(phone: string | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("8")) return `7${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("9")) return `7${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return digits;
  return undefined;
}

/** Форматирует способ оплаты из ответа ЮKassa для отображения владельцу и покупателю. */
export function formatYooKassaMethod(pm?: YooKassaPaymentResponse["payment_method"]): string {
  if (!pm) return "ЮKassa";
  switch (pm.type) {
    case "sberbank":
      return "SberPay (Сбербанк)";
    case "sbp":
      return "СБП (Система быстрых платежей)";
    case "yoo_money":
      return "ЮMoney";
    case "tinkoff_bank":
      return "T-Pay";
    case "bank_card": {
      const cardType = pm.card?.card_type ? `${pm.card.card_type} ` : "";
      const last4 = pm.card?.last4 ? `•••• ${pm.card.last4}` : "";
      const details = `${cardType}${last4}`.trim();
      return details ? `Банковская карта (${details})` : "Банковская карта (ЮKassa)";
    }
    default:
      return pm.title || "ЮKassa";
  }
}

export function formatYooKassaMethodsList(methods?: string[]): string[] {
  const labels: Record<string, string> = {
    bank_card: "Банковские карты",
    yoo_money: "ЮMoney",
    sberbank: "SberPay",
    sbp: "СБП",
    tinkoff_bank: "T-Pay",
    mir_pay: "Mir Pay",
  };
  return (methods ?? []).map((m) => labels[m] ?? m);
}

// ============================================================================
// ЮMoney Quickpay (личный кошелёк физлица без ИП и самозанятости)
// ============================================================================

export interface YooMoneyQuickpayParams {
  receiver: string;
  sum: string;
  label: string;
  targets: string;
  successURL: string;
  paymentType: "AC" | "PC";
}

export function buildYooMoneyQuickpayParams(input: {
  wallet: string;
  amountRub: number;
  orderId: string;
  description: string;
  successUrl: string;
  paymentType?: "AC" | "PC";
}): YooMoneyQuickpayParams {
  return {
    receiver: input.wallet.trim(),
    sum: input.amountRub.toFixed(2),
    label: input.orderId.slice(0, 64),
    targets: input.description.slice(0, 150),
    successURL: input.successUrl,
    paymentType: input.paymentType ?? "AC",
  };
}

/**
 * Проверяет подпись HTTP-уведомления ЮMoney (SHA-1).
 * Официальный порядок полей:
 * notification_type&operation_id&amount&currency&datetime&sender&codepro&notification_secret&label
 */
export function verifyYooMoneyNotificationSignature(
  body: Record<string, unknown>,
  notificationSecret: string,
): boolean {
  const provided = String(body["sha1_hash"] ?? "").trim().toLowerCase();
  if (!provided || !notificationSecret) return false;
  const parts = [
    String(body["notification_type"] ?? ""),
    String(body["operation_id"] ?? ""),
    String(body["amount"] ?? ""),
    String(body["currency"] ?? ""),
    String(body["datetime"] ?? ""),
    String(body["sender"] ?? ""),
    String(body["codepro"] ?? ""),
    notificationSecret,
    String(body["label"] ?? ""),
  ];
  const expected = createHash("sha1").update(parts.join("&"), "utf8").digest("hex").toLowerCase();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
