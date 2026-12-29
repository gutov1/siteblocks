import type { FastifyInstance } from "fastify";
import type { BillingService } from "../billing/service.js";
import type { FormsService } from "../forms/service.js";

/**
 * Вебхуки платёжных систем:
 * - POST /api/webhooks/yookassa — уведомления ЮKassa (всегда перепроверяются через GET /v3/payments/{id})
 * - POST /api/webhooks/yoomoney — HTTP-уведомления ЮMoney Quickpay (проверка SHA-1 подписи)
 */
export async function webhooksRoutes(app: FastifyInstance, opts: { billing: BillingService; forms: FormsService }) {
  const { billing, forms } = opts;

  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });

  app.post("/yookassa", { bodyLimit: 64 * 1024 }, async (req) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as {
      event?: string;
      object?: { id?: string; payment_id?: string; metadata?: Record<string, string> };
    };
    const obj = body.object;
    if (!obj) return { ok: true, ignored: true };

    const metadata = obj.metadata ?? {};
    if (metadata["kind"] === "site_order" && metadata["orderId"]) {
      await forms.syncYooKassaOrder(metadata["orderId"]);
      return { ok: true };
    }

    const paymentId = obj.id ?? obj.payment_id;
    if (paymentId) {
      await billing.syncByProviderPaymentId(paymentId);
    }
    return { ok: true };
  });

  app.post("/yoomoney", { bodyLimit: 64 * 1024 }, async (req) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    return forms.handleYooMoneyWebhook(body);
  });
}
