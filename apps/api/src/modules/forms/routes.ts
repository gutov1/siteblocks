import { z } from "zod";
import type { FastifyInstance, FastifyReply } from "fastify";
import { esc } from "@siteblocks/blocks";
import type { Env } from "../../env.js";
import { buildYooMoneyQuickpayParams } from "../../lib/payments.js";
import { parsePriceRub } from "../../lib/pricing.js";
import { siteBaseUrl } from "../publish/service.js";
import { stripInternalData, type FormsService } from "./service.js";

const Filter = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  form: z.string().max(64).optional(),
});

/** Формы опубликованных сайтов отправляют заявки с других адресов, поэтому маршрут открыт для CORS. */
function cors(reply: FastifyReply) {
  reply
    .header("Access-Control-Allow-Origin", "*")
    .header("Access-Control-Allow-Methods", "POST, OPTIONS, GET")
    .header("Access-Control-Allow-Headers", "Content-Type");
}

const THANKS = (ok: boolean, text: string) =>
  `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${ok ? "Заявка отправлена" : "Ошибка"}</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a"><div style="text-align:center;max-width:420px;padding:32px;background:#fff;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.08);margin:16px"><h1 style="font-size:24px;margin:0 0 12px;color:${ok ? "#0773f2" : "#ef4444"}">${ok ? "Спасибо!" : "Не удалось отправить"}</h1><p style="color:#64748b;line-height:1.5;margin:0 0 24px">${esc(text)}</p><p><a href="javascript:history.back()" style="display:inline-block;padding:10px 20px;background:#0773f2;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Вернуться на сайт</a></p></div></body></html>`;

const PAY_PAGE_STYLES = `
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif;
    background: #f8fafc; color: #0f172a; min-height: 100vh;
    display: grid; place-items: center; padding: 24px 16px;
  }
  .pay-card {
    background: #ffffff; width: 100%; max-width: 480px;
    border-radius: 20px; border: 1px solid #e2e8f0;
    box-shadow: 0 16px 40px -8px rgba(15, 23, 42, 0.1); overflow: hidden;
  }
  .pay-head {
    background: linear-gradient(135deg, #0773f2 0%, #0099ff 100%);
    color: #fff; padding: 24px 28px;
  }
  .pay-head.yoomoney {
    background: linear-gradient(135deg, #7c3aed 0%, #8b3ffd 100%);
  }
  .pay-badge {
    display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700;
    background: rgba(255, 255, 255, 0.2); padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;
  }
  .pay-title { font-size: 20px; font-weight: 800; margin: 0 0 4px; }
  .pay-sub { font-size: 13.5px; opacity: 0.92; margin: 0; }
  .pay-body { padding: 24px 28px; }
  .order-box { background: #f1f5f9; border-radius: 12px; padding: 14px 18px; margin-bottom: 20px; }
  .order-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 6px; }
  .order-row:last-child { margin-bottom: 0; }
  .order-label { font-size: 13px; color: #64748b; font-weight: 500; flex-shrink: 0; }
  .order-val { font-size: 14px; font-weight: 600; color: #0f172a; text-align: right; }
  .order-price { font-size: 22px; font-weight: 800; color: #0773f2; }
  .method-title { font-size: 13.5px; font-weight: 700; margin-bottom: 10px; color: #334155; }
  .methods { display: grid; gap: 10px; margin-bottom: 20px; }
  .method-label {
    display: flex; align-items: center; gap: 12px; padding: 12px 14px;
    border: 1.5px solid #e2e8f0; border-radius: 12px; cursor: pointer; transition: all 0.15s ease;
  }
  .method-label:hover { border-color: #97c3f7; background: #f8fbff; }
  .method-label input[type="radio"] { accent-color: #0773f2; width: 18px; height: 18px; }
  .method-text strong { display: block; font-size: 14px; }
  .method-text small { font-size: 12px; color: #64748b; }
  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 4px; color: #475569; }
  .field input {
    width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; font-size: 14px;
  }
  .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .btn-pay {
    display: inline-block; text-align: center; text-decoration: none;
    width: 100%; padding: 14px; border: 0; border-radius: 12px;
    background: linear-gradient(135deg, #0773f2 0%, #1e88e5 100%);
    color: #fff; font: inherit; font-weight: 700; font-size: 15.5px; cursor: pointer;
    box-shadow: 0 4px 14px rgba(7, 115, 242, 0.35); transition: all 0.15s ease;
  }
  .btn-pay.yoomoney { background: linear-gradient(135deg, #7c3aed 0%, #8b3ffd 100%); box-shadow: 0 4px 14px rgba(124, 58, 237, 0.35); }
  .btn-pay:hover { opacity: 0.94; transform: translateY(-1px); }
  .btn-secondary {
    display: inline-block; text-align: center; text-decoration: none;
    width: 100%; padding: 12px; border: 1.5px solid #e2e8f0; border-radius: 12px;
    background: #fff; color: #334155; font: inherit; font-weight: 600; font-size: 14.5px; cursor: pointer; margin-top: 10px;
  }
  .security-note {
    text-align: center; font-size: 12px; color: #64748b; margin-top: 14px;
    display: flex; align-items: center; justify-content: center; gap: 6px;
  }
`;

function orderSummaryHtml(data: Record<string, string>): string {
  const item = esc(data["Товар"] || "Товар");
  const price = esc(data["Сумма"] || "0 ₽");
  const customer = esc(data["Покупатель"] || "");
  const phone = esc(data["Телефон"] || "");
  const address = esc(data["Адрес / Комментарий"] || "");
  const delivery = esc(data["Способ получения"] || "");
  const promo = esc(data["Промокод"] || "");

  return `<div class="order-box">
    <div class="order-row"><span class="order-label">Наименование</span><span class="order-val">${item}</span></div>
    ${customer ? `<div class="order-row"><span class="order-label">Получатель</span><span class="order-val">${customer}${phone ? ` (${phone})` : ""}</span></div>` : ""}
    ${delivery ? `<div class="order-row"><span class="order-label">Способ получения</span><span class="order-val">${delivery}</span></div>` : ""}
    ${address ? `<div class="order-row"><span class="order-label">Адрес / комментарий</span><span class="order-val">${address}</span></div>` : ""}
    ${promo ? `<div class="order-row"><span class="order-label">Промокод</span><span class="order-val" style="color:#10b981;font-weight:700">${promo}</span></div>` : ""}
    <div class="order-row" style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1">
      <span class="order-label" style="font-size:15px;font-weight:700">Итого к оплате</span>
      <span class="order-price">${price}</span>
    </div>
  </div>`;
}

function renderMockPayPage(orderId: string, siteName: string, data: Record<string, string>): string {
  const price = esc(data["Сумма"] || "0 ₽");
  const safeSiteName = esc(siteName);

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Оплата заказа — ${safeSiteName}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>${PAY_PAGE_STYLES}</style>
</head>
<body>
  <div class="pay-card">
    <div class="pay-head">
      <div class="pay-badge">🔒 Тестовый эквайринг</div>
      <h1 class="pay-title">${safeSiteName}</h1>
      <p class="pay-sub">Оплата заказа №${orderId.slice(0, 8).toUpperCase()}</p>
    </div>
    <div class="pay-body">
      ${orderSummaryHtml(data)}
      <form method="post" action="/api/public/pay/${orderId}/confirm">
        <div class="method-title">Способ онлайн-оплаты</div>
        <div class="methods">
          <label class="method-label">
            <input type="radio" name="method" value="Банковская карта" id="method-card" checked onchange="toggleMethod('card')">
            <div class="method-text">
              <strong>💳 Банковская карта (МИР, Visa, MC)</strong>
              <small>Моментальное зачисление без комиссии</small>
            </div>
          </label>
          <label class="method-label">
            <input type="radio" name="method" value="СБП (Система быстрых платежей)" id="method-sbp" onchange="toggleMethod('sbp')">
            <div class="method-text">
              <strong>⚡ СБП (по QR-коду)</strong>
              <small>Приложение любого банка РФ (Сбер, Т-Банк, ВТБ)</small>
            </div>
          </label>
        </div>

        <div id="box-card">
          <div class="field"><label>Номер карты</label><input type="text" value="2200 4589 1234 9876" readonly></div>
          <div class="row-2">
            <div class="field"><label>Срок</label><input type="text" value="12/28" readonly></div>
            <div class="field"><label>CVC</label><input type="password" value="777" readonly></div>
          </div>
        </div>

        <div id="box-sbp" style="display:none;text-align:center;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:16px">
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:10px">Оплата через СБП</div>
          <div style="display:inline-block;padding:10px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:8px">
            <svg width="140" height="140" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="140" height="140" fill="white"/>
              <path fill-rule="evenodd" clip-rule="evenodd" d="M10 10H50V50H10V10ZM20 20H40V40H20V20ZM10 90H50V130H10V90ZM20 100H40V120H20V100ZM90 10H130V50H90V10ZM100 20H120V40H100V20ZM65 15H75V35H65V15ZM25 65H45V75H25V65ZM95 65H115V75H95V65ZM65 85H75V105H65V85ZM65 115H85V125H65V115ZM95 95H105V115H95V95ZM115 115H130V130H115V115Z" fill="#0f172a"/>
              <rect x="58" y="58" width="24" height="24" rx="4" fill="#0773f2"/>
              <path d="M64 70L70 76L76 64" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div style="font-size:12px;color:#64748b">Отсканируйте QR-код в мобильном приложении вашего банка</div>
        </div>

        <button type="submit" class="btn-pay" id="pay-btn">Оплатить ${price} (тестовый платеж)</button>
        <div class="security-note"><span>🔒 Тестовый эквайринг (имитация оплаты; настройте ЮKassa или ЮMoney в «Настройках сайта»)</span></div>
      </form>
      <script>
        var priceText = ${JSON.stringify(data["Сумма"] || "0 ₽")};
        function toggleMethod(m) {
          var bc = document.getElementById('box-card');
          var bs = document.getElementById('box-sbp');
          var btn = document.getElementById('pay-btn');
          if (m === 'sbp') {
            if (bc) bc.style.display = 'none';
            if (bs) bs.style.display = 'block';
            if (btn) btn.textContent = 'Подтвердить оплату через СБП (' + priceText + ')';
          } else {
            if (bc) bc.style.display = 'block';
            if (bs) bs.style.display = 'none';
            if (btn) btn.textContent = 'Оплатить картой (' + priceText + ')';
          }
        }
      </script>
    </div>
  </div>
</body>
</html>`;
}

function renderYooMoneyPayPage(
  orderId: string,
  siteName: string,
  data: Record<string, string>,
  wallet: string,
  amountRub: number,
  successUrl: string,
  backUrl: string,
): string {
  const safeSiteName = esc(siteName);
  const price = esc(data["Сумма"] || `${amountRub} ₽`);
  const qp = buildYooMoneyQuickpayParams({
    wallet,
    amountRub,
    orderId,
    description: `Заказ #${orderId.slice(0, 8).toUpperCase()} — ${siteName}`,
    successUrl,
  });

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Оплата через ЮMoney — ${safeSiteName}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>${PAY_PAGE_STYLES}</style>
</head>
<body>
  <div class="pay-card">
    <div class="pay-head yoomoney">
      <div class="pay-badge">🔒 ЮMoney · Приём платежей в РФ</div>
      <h1 class="pay-title">${safeSiteName}</h1>
      <p class="pay-sub">Заказ №${orderId.slice(0, 8).toUpperCase()}</p>
    </div>
    <div class="pay-body">
      ${orderSummaryHtml(data)}
      <form method="POST" action="https://yoomoney.ru/quickpay/confirm">
        <input type="hidden" name="receiver" value="${esc(qp.receiver)}">
        <input type="hidden" name="quickpay-form" value="button">
        <input type="hidden" name="sum" value="${esc(qp.sum)}" data-type="number">
        <input type="hidden" name="label" value="${esc(qp.label)}">
        <input type="hidden" name="targets" value="${esc(qp.targets)}">
        <input type="hidden" name="successURL" value="${esc(qp.successURL)}">

        <div class="method-title">Выберите способ оплаты в ЮMoney</div>
        <div class="methods">
          <label class="method-label">
            <input type="radio" name="paymentType" value="AC" checked>
            <div class="method-text">
              <strong>💳 Банковская карта РФ (Сбербанк, МИР, Visa, MC)</strong>
              <small>Оплата картой любого российского банка на защищённой странице ЮMoney</small>
            </div>
          </label>
          <label class="method-label">
            <input type="radio" name="paymentType" value="PC">
            <div class="method-text">
              <strong>👛 Кошелёк ЮMoney</strong>
              <small>Мгновенный перевод с баланса вашего кошелька ЮMoney</small>
            </div>
          </label>
        </div>

        <button type="submit" class="btn-pay yoomoney">Перейти к оплате ${price} в ЮMoney →</button>
        <a href="${esc(backUrl)}" class="btn-secondary">Вернуться в магазин</a>
        <div class="security-note"><span>🔒 Данные карты вводятся на официальной странице yoomoney.ru</span></div>
      </form>
    </div>
  </div>
</body>
</html>`;
}

function renderStatusPage(opts: {
  orderId: string;
  siteName: string;
  data: Record<string, string>;
  backUrl: string;
  kind: "paid" | "canceled" | "pending" | "refunded";
  continueUrl?: string;
  canRetry?: boolean;
  pollStatus?: boolean;
}): string {
  const { orderId, siteName, data, backUrl, kind, continueUrl, canRetry, pollStatus } = opts;
  const item = esc(data["Товар"] || "Товар");
  const price = esc(data["Сумма"] || "0 ₽");
  const method = esc(data["Способ оплаты"] || data["Провайдер"] || "Онлайн-оплата");
  const paymentId = esc(data["ID платежа"] || "");
  const safeSiteName = esc(siteName);
  const delivery = esc(data["Способ получения"] || "");

  const ui = {
    paid: {
      icon: "✓",
      iconBg: "#ecfdf5",
      iconColor: "#10b981",
      title: "Заказ успешно оплачен!",
      sub: `Спасибо за покупку в магазине «${safeSiteName}». Чек сформирован, заказ передан в обработку.`,
      statusText: "Оплачено",
      statusColor: "#10b981",
    },
    refunded: {
      icon: "↩",
      iconBg: "#f1f5f9",
      iconColor: "#475569",
      title: "По заказу оформлен возврат",
      sub: `Средства по заказу в магазине «${safeSiteName}» возвращены покупателю.`,
      statusText: "Возврат",
      statusColor: "#475569",
    },
    canceled: {
      icon: "✕",
      iconBg: "#fef2f2",
      iconColor: "#ef4444",
      title: "Платёж отменён",
      sub: "Оплата не была завершена или отклонена банком. Вы можете попробовать оплатить заказ ещё раз.",
      statusText: "Отменено",
      statusColor: "#ef4444",
    },
    pending: {
      icon: "⏳",
      iconBg: "#fffbeb",
      iconColor: "#d97706",
      title: "Ожидаем подтверждения оплаты",
      sub: "Платёж находится в обработке. Как только банк подтвердит зачисление, статус обновится автоматически.",
      statusText: "Ожидает оплаты",
      statusColor: "#d97706",
    },
  }[kind];

  const pollScript = pollStatus
    ? `<script>
        setInterval(function(){
          fetch('/api/public/pay/${esc(orderId)}/status')
            .then(function(r){ return r.json(); })
            .then(function(j){ if (j && j.status && j.status !== 'Ожидает оплаты') location.reload(); })
            .catch(function(){});
        }, 3000);
      </script>`
    : "";

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>${ui.title} — ${safeSiteName}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif;
      background: #f8fafc; color: #0f172a; min-height: 100vh;
      display: grid; place-items: center; padding: 24px 16px;
    }
    .card {
      background: #fff; width: 100%; max-width: 460px;
      border-radius: 20px; border: 1px solid #e2e8f0;
      box-shadow: 0 16px 40px -8px rgba(15, 23, 42, 0.1); padding: 36px 30px; text-align: center;
    }
    .check {
      width: 68px; height: 68px; margin: 0 auto 18px; border-radius: 50%;
      background: ${ui.iconBg}; color: ${ui.iconColor}; display: grid; place-items: center;
      font-size: 32px; font-weight: 800;
    }
    h1 { font-size: 22px; font-weight: 800; margin: 0 0 8px; color: #0f172a; }
    p { color: #64748b; font-size: 14px; margin: 0 0 20px; line-height: 1.5; }
    .receipt {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;
      padding: 16px; margin-bottom: 22px; text-align: left; font-size: 13.5px;
    }
    .row { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
    .row:last-child { margin-bottom: 0; }
    .row strong { color: #0f172a; text-align: right; }
    .btn {
      display: inline-block; width: 100%; padding: 13px; border-radius: 10px; border: 0;
      background: #0773f2; color: #fff; text-decoration: none; font: inherit; font-weight: 700; font-size: 15px; cursor: pointer;
      box-shadow: 0 4px 12px rgba(7, 115, 242, 0.3);
    }
    .btn-ghost {
      display: inline-block; width: 100%; padding: 12px; border-radius: 10px; margin-top: 10px;
      border: 1.5px solid #e2e8f0; background: #fff; color: #334155; text-decoration: none; font: inherit; font-weight: 600; font-size: 14.5px; cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="check">${ui.icon}</div>
    <h1>${ui.title}</h1>
    <p>${ui.sub}</p>
    <div class="receipt">
      <div class="row"><span>Номер заказа:</span><strong>#${orderId.slice(0, 8).toUpperCase()}</strong></div>
      <div class="row"><span>Товар:</span><strong>${item}</strong></div>
      ${delivery ? `<div class="row"><span>Способ получения:</span><strong>${delivery}</strong></div>` : ""}
      <div class="row"><span>Сумма:</span><strong style="color:#0773f2">${price}</strong></div>
      <div class="row"><span>Оплата:</span><strong>${method}</strong></div>
      ${paymentId ? `<div class="row"><span>ID платежа:</span><strong style="font-family:monospace;font-size:12px">${paymentId}</strong></div>` : ""}
      <div class="row"><span>Статус:</span><strong style="color:${ui.statusColor}">${ui.statusText}</strong></div>
    </div>
    ${continueUrl && kind === "pending" ? `<a href="${esc(continueUrl)}" class="btn">Перейти к оплате в ЮKassa</a>` : ""}
    ${canRetry && kind === "canceled" ? `<form method="post" action="/api/public/pay/${esc(orderId)}/retry"><button type="submit" class="btn">Оплатить повторно</button></form>` : ""}
    ${kind === "pending" ? `<a href="/api/public/pay/${esc(orderId)}" class="btn-ghost">Обновить статус</a>` : ""}
    <a href="${esc(backUrl)}" class="${kind === "paid" || kind === "refunded" ? "btn" : "btn-ghost"}">Вернуться в магазин</a>
  </div>
  ${pollScript}
</body>
</html>`;
}

export async function formsRoutes(app: FastifyInstance, opts: { forms: FormsService; env?: Env }) {
  const { forms, env } = opts;
  const apiBase = (env?.PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const siteBackUrl = (subdomain?: string) => (env && subdomain ? `${siteBaseUrl(env, subdomain)}/` : "javascript:history.go(-2)");

  // обычная HTML-форма без JavaScript отправляет application/x-www-form-urlencoded
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });

  app.options("/public/forms/:siteId", async (_req, reply) => {
    cors(reply);
    return reply.code(204).send();
  });

  app.options("/public/forms/order/:siteId", async (_req, reply) => {
    cors(reply);
    return reply.code(204).send();
  });

  app.post("/public/forms/:siteId", { bodyLimit: 64 * 1024 }, async (req, reply) => {
    cors(reply);
    const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const wantsHtml = !String(req.headers["content-type"] ?? "").includes("application/json");
    try {
      await forms.submit(siteId, body, req.ip);
      return wantsHtml ? reply.type("text/html; charset=utf-8").send(THANKS(true, "Заявка отправлена, мы скоро свяжемся с вами.")) : { ok: true };
    } catch (error) {
      if (wantsHtml && error instanceof Error) {
        return reply.code(400).type("text/html; charset=utf-8").send(THANKS(false, error.message));
      }
      throw error;
    }
  });

  /** Оформление заказа с витрины товаров */
  app.post("/public/forms/order/:siteId", { bodyLimit: 64 * 1024 }, async (req, reply) => {
    cors(reply);
    const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const wantsJson = String(req.headers["content-type"] ?? "").includes("application/json");
    try {
      const { orderId, payUrl, provider } = await forms.createOrder(siteId, body, req.ip);
      if (wantsJson) {
        return { ok: true, orderId, payUrl, provider };
      }
      return reply.redirect(payUrl, 303);
    } catch (error) {
      if (!wantsJson && error instanceof Error) {
        return reply.code(400).type("text/html; charset=utf-8").send(THANKS(false, error.message));
      }
      throw error;
    }
  });

  /** Страница оплаты / возврата со шлюза оплаты заказа */
  app.get("/public/pay/:orderId", async (req, reply) => {
    const { orderId } = z.object({ orderId: z.uuid() }).parse(req.params);
    const query = (req.query ?? {}) as Record<string, string>;
    let order = await forms.getOrder(orderId);
    let raw = (order.data ?? {}) as Record<string, unknown>;

    // Если заказ через ЮKassa — сразу синхронизируем актуальный статус через API ЮKassa (работает даже на localhost)
    if (raw["_provider"] === "yookassa" && raw["Статус"] === "Ожидает оплаты") {
      try {
        const synced = await forms.syncYooKassaOrder(orderId);
        raw = synced.data;
      } catch {
        // Если ЮKassa временно недоступна, показываем текущее состояние заказа
      }
    }

    const data = stripInternalData(raw);
    const backUrl = siteBackUrl(order.site.subdomain);

    if (data["Статус"] === "Оплачено") {
      return reply.type("text/html; charset=utf-8").send(renderStatusPage({ orderId: order.id, siteName: order.site.name, data, backUrl, kind: "paid" }));
    }
    if (data["Статус"] === "Возврат") {
      return reply.type("text/html; charset=utf-8").send(renderStatusPage({ orderId: order.id, siteName: order.site.name, data, backUrl, kind: "refunded" }));
    }
    if (data["Статус"] === "Отменено") {
      return reply.type("text/html; charset=utf-8").send(
        renderStatusPage({
          orderId: order.id,
          siteName: order.site.name,
          data,
          backUrl,
          kind: "canceled",
          canRetry: raw["_provider"] === "yookassa",
        }),
      );
    }

    if (raw["_provider"] === "yookassa") {
      return reply.type("text/html; charset=utf-8").send(
        renderStatusPage({
          orderId: order.id,
          siteName: order.site.name,
          data,
          backUrl,
          kind: "pending",
          continueUrl: typeof raw["_paymentUrl"] === "string" ? raw["_paymentUrl"] : undefined,
          pollStatus: true,
        }),
      );
    }

    if (raw["_provider"] === "yoomoney") {
      if (query["returned"] === "1") {
        return reply.type("text/html; charset=utf-8").send(
          renderStatusPage({
            orderId: order.id,
            siteName: order.site.name,
            data,
            backUrl,
            kind: "pending",
            pollStatus: true,
          }),
        );
      }
      const wallet = String(raw["_yoomoneyWallet"] ?? "");
      const amountRub = typeof raw["_amountRub"] === "number" ? raw["_amountRub"] : parsePriceRub(data["Сумма"]);
      const successUrl = `${apiBase}/api/public/pay/${order.id}?returned=1`;
      return reply
        .type("text/html; charset=utf-8")
        .send(renderYooMoneyPayPage(order.id, order.site.name, data, wallet, amountRub, successUrl, backUrl));
    }

    return reply.type("text/html; charset=utf-8").send(renderMockPayPage(order.id, order.site.name, data));
  });

  /** Статус заказа для автообновления на странице ожидания оплаты */
  app.get("/public/pay/:orderId/status", async (req, reply) => {
    cors(reply);
    const { orderId } = z.object({ orderId: z.uuid() }).parse(req.params);
    const order = await forms.getOrder(orderId);
    let raw = (order.data ?? {}) as Record<string, unknown>;
    if (raw["_provider"] === "yookassa" && raw["Статус"] === "Ожидает оплаты") {
      try {
        raw = (await forms.syncYooKassaOrder(orderId)).data;
      } catch {
        // оставляем текущий статус
      }
    }
    return { status: String(raw["Статус"] ?? "Ожидает оплаты") };
  });

  /** Повторная попытка оплаты заказа в ЮKassa */
  app.post("/public/pay/:orderId/retry", async (req, reply) => {
    const { orderId } = z.object({ orderId: z.uuid() }).parse(req.params);
    const { redirectUrl } = await forms.retryYooKassaOrder(orderId);
    return reply.redirect(redirectUrl, 303);
  });

  /** Подтверждение оплаты заказа (только во встроенном тестовом режиме mock) */
  app.post("/public/pay/:orderId/confirm", async (req, reply) => {
    const { orderId } = z.object({ orderId: z.uuid() }).parse(req.params);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const method = String(body["method"] ?? "Банковская карта");
    const wantsJson = String(req.headers["content-type"] ?? "").includes("application/json");

    const { submission, site, data } = await forms.confirmOrderPayment(orderId, method);

    if (wantsJson) {
      return { ok: true, status: "paid", orderId };
    }
    return reply.type("text/html; charset=utf-8").send(
      renderStatusPage({
        orderId: submission.id,
        siteName: site.name,
        data: stripInternalData(data),
        backUrl: siteBackUrl(site.subdomain),
        kind: "paid",
      }),
    );
  });

  await app.register(async (secured) => {
    secured.addHook("preHandler", app.authenticate);

    secured.get("/sites/:siteId/submissions", async (req) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      return { submissions: await forms.list(req.user.sub, siteId, Filter.parse(req.query)) };
    });

    secured.get("/sites/:siteId/submissions.csv", async (req, reply) => {
      const { siteId } = z.object({ siteId: z.uuid() }).parse(req.params);
      const csv = await forms.csv(req.user.sub, siteId, Filter.parse(req.query));
      return reply.type("text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="zayavki.csv"').send(csv);
    });

    /** Проверка статуса заказа в ЮKassa вручную из кабинета */
    secured.post("/sites/:siteId/orders/:orderId/sync", async (req) => {
      const { siteId, orderId } = z.object({ siteId: z.uuid(), orderId: z.uuid() }).parse(req.params);
      return forms.syncOrderByOwner(req.user.sub, siteId, orderId);
    });

    /** Ручное подтверждение оплаты владельцем (для ЮMoney на localhost без туннеля) */
    secured.post("/sites/:siteId/orders/:orderId/confirm", async (req) => {
      const { siteId, orderId } = z.object({ siteId: z.uuid(), orderId: z.uuid() }).parse(req.params);
      return forms.confirmOrderManually(req.user.sub, siteId, orderId);
    });

    /** Возврат средств по заказу через API ЮKassa */
    secured.post("/sites/:siteId/orders/:orderId/refund", async (req) => {
      const { siteId, orderId } = z.object({ siteId: z.uuid(), orderId: z.uuid() }).parse(req.params);
      return forms.refundOrderByOwner(req.user.sub, siteId, orderId);
    });
  });
}
