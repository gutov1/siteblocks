import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, "JWT_SECRET должен быть не короче 16 символов"),
  PORT: z.coerce.number().int().default(3000),
  SITES_BASE_DOMAIN: z.string().default("localhost"),
  /** Публичный адрес API: на него отправляют заявки формы опубликованных и экспортированных сайтов */
  PUBLIC_API_URL: z.string().url().default("http://localhost:3000"),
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
  /** mock — оплата подтверждается на тестовой странице; yookassa — настоящий платежный сервис */
  PAYMENTS_MODE: z.enum(["mock", "yookassa"]).default("mock"),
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
