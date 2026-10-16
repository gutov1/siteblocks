import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export interface Notifier {
  email(to: string, subject: string, text: string): Promise<void>;
  telegram(chatId: string, text: string): Promise<void>;
}

/**
 * Уведомления (SI-4).
 * - Telegram: если задан TELEGRAM_BOT_TOKEN, сообщение отправляется через Telegram Bot API.
 * - E-mail: в учебной версии письма складываются в файл storage/outbox.log
 *   (при развертывании здесь подключается SMTP-сервер — интерфейс Notifier не меняется).
 */
export function createNotifier(opts: { storageRoot: string; telegramToken?: string; log?: (msg: string) => void }): Notifier {
  const outbox = path.join(opts.storageRoot, "outbox.log");
  return {
    async email(to, subject, text) {
      await mkdir(path.dirname(outbox), { recursive: true });
      await appendFile(outbox, `--- ${new Date().toISOString()}\nTo: ${to}\nSubject: ${subject}\n\n${text}\n\n`, "utf8");
      opts.log?.(`Письмо для ${to}: ${subject}`);
    },
    async telegram(chatId, text) {
      if (!opts.telegramToken) {
        opts.log?.(`Telegram не настроен, сообщение для ${chatId} не отправлено`);
        return;
      }
      const res = await fetch(`https://api.telegram.org/bot${opts.telegramToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) opts.log?.(`Telegram ответил ${res.status}`);
    },
  };
}

/** Заглушка для тестов: запоминает отправленные сообщения. */
export function createMemoryNotifier() {
  const sent: { channel: "email" | "telegram"; to: string; subject?: string; text: string }[] = [];
  const notifier: Notifier = {
    async email(to, subject, text) {
      sent.push({ channel: "email", to, subject, text });
    },
    async telegram(chatId, text) {
      sent.push({ channel: "telegram", to: chatId, text });
    },
  };
  return { notifier, sent };
}
