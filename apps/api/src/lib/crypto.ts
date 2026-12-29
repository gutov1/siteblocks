import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";
const IV_LEN = 12;
const TAG_LEN = 16;

function deriveKey(masterSecret: string): Buffer {
  return createHash("sha256").update(`siteblocks:secrets:v1:${masterSecret}`).digest();
}

/** Шифрует секретный ключ (ЮKassa / ЮMoney) перед сохранением в БД (AES-256-GCM). */
export function encryptSecret(plain: string, masterSecret: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(masterSecret), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

/** Расшифровывает секретный ключ из БД. Возвращает undefined, если строка пуста или повреждена. */
export function decryptSecret(stored: string | undefined | null, masterSecret: string): string | undefined {
  if (!stored) return undefined;
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
    if (raw.length <= IV_LEN + TAG_LEN) return undefined;
    const iv = raw.subarray(0, IV_LEN);
    const tag = raw.subarray(IV_LEN, IV_LEN + TAG_LEN);
    const ciphertext = raw.subarray(IV_LEN + TAG_LEN);
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(masterSecret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return undefined;
  }
}

/** Возвращает безопасную маску секрета для отображения в UI (никогда не раскрывает ключ целиком). */
export function maskSecret(plain: string | undefined | null): string {
  if (!plain) return "";
  if (plain.length <= 4) return "••••";
  return `••••••••${plain.slice(-4)}`;
}
