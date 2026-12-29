import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, "JWT_SECRET должен быть не короче 16 символов"),
  PORT: z.coerce.number().int().default(3000),
  SITES_BASE_DOMAIN: z.string().default("localhost"),
  /** Публичный адрес API: на него отправляют заявки формы опубликованных и экспортированных сайтов */
  PUBLIC_API_URL: z.string().url().default("http://localhost:3000"),
  /** Публичный адрес веб-приложения (для возврата после оплаты тарифов; локально http://localhost:5173) */
  PUBLIC_WEB_URL: z.string().url().default("http://localhost:5173"),
  /** Протокол опубликованных сайтов (локально http, в интернете https) */
  SITES_PROTOCOL: z.enum(["http", "https"]).default("http"),
  /** Порт, который добавляется к адресу сайта локально (в интернете пусто) */
  SITES_PORT: z.string().default("3000"),
  /** Папка для файлов: загрузки, опубликованные сайты, архивы экспорта */
  STORAGE_DIR: z.string().default("storage"),
  /** IP-адрес сервера для A-записи собственного домена; если пусто — пользователю предлагается CNAME */
  PLATFORM_IP: z.string().optional(),
  /** simulate — сертификат отмечается выпущенным (локальная версия); caddy — сертификаты выпускает Caddy */
  SSL_MODE: z.enum(["simulate", "caddy"]).default("simulate"),
  /** mock — оплата подтверждается на тестовой странице; yookassa — настоящий платежный сервис ЮKassa */
  PAYMENTS_MODE: z.enum(["mock", "yookassa"]).default("mock"),
  /** Глобальные ключи ЮKassa (тарифы платформы и режим по умолчанию для созданных сайтов) */
  YOOKASSA_SHOP_ID: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  YOOKASSA_SECRET_KEY: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  /** Передавать ли фискальный чек 54-ФЗ (receipt) в ЮKassa по умолчанию */
  YOOKASSA_SEND_RECEIPT: z
    .enum(["true", "false", "1", "0", ""])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  /** Токен Telegram-бота для уведомлений о заявках (необязательно) */
  TELEGRAM_BOT_TOKEN: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Некорректные переменные окружения: ${details}`);
  }
  return parsed.data;
}
