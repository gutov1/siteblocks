import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { BillingService } from "./service.js";

export async function billingRoutes(app: FastifyInstance, opts: { billing: BillingService }) {
  const { billing } = opts;
  app.addHook("preHandler", app.authenticate);

  app.get("/plans", async () => ({ plans: await billing.plans() }));
  app.get("/", async (req) => billing.overview(req.user.sub));

  app.post("/checkout", async (req, reply) => {
    const body = z.object({ plan: z.enum(["business", "pro"]), months: z.union([z.literal(1), z.literal(12)]) }).parse(req.body);
    return reply.code(201).send(await billing.checkout(req.user.sub, body.plan, body.months));
  });

  app.get("/payments/:paymentId", async (req) => {
    const { paymentId } = z.object({ paymentId: z.uuid() }).parse(req.params);
    return { payment: await billing.payment(req.user.sub, paymentId) };
  });

  /** Принудительная проверка статуса платежа у ЮKassa. */
  app.post("/payments/:paymentId/sync", async (req) => {
    const { paymentId } = z.object({ paymentId: z.uuid() }).parse(req.params);
    return billing.syncPayment(req.user.sub, paymentId);
  });

  /** Имитация подтверждения платежа платежным сервисом (только в режиме PAYMENTS_MODE=mock). */
  app.post("/payments/:paymentId/confirm", async (req) => {
    const { paymentId } = z.object({ paymentId: z.uuid() }).parse(req.params);
    const { success } = z.object({ success: z.boolean().default(true) }).parse(req.body ?? {});
    return billing.confirm(req.user.sub, paymentId, success);
  });

  app.post("/downgrade", async (req) => {
    await billing.downgrade(req.user.sub);
    return { ok: true };
  });
}
