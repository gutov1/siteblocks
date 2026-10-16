import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { HttpError } from "../../lib/errors.js";
import type { Storage } from "../../lib/storage.js";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * Тип файла определяется по сигнатуре (первым байтам), а не по расширению или заголовку
 * браузера — так под видом картинки нельзя загрузить HTML или скрипт. SVG не принимается:
 * он может содержать JavaScript.
 */
export function detectImage(buf: Buffer): "png" | "jpg" | "gif" | "webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.toString("ascii", 0, 4) === "GIF8") return "gif";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function uploadsRoutes(app: FastifyInstance, opts: { storage: Storage }) {
  app.addHook("preHandler", app.authenticate);

  app.post("/", async (req, reply) => {
    const file = await req.file({ limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
    if (!file) throw new HttpError(400, "Файл не передан");
    const buf = await file.toBuffer();
    if (file.file.truncated) throw new HttpError(413, "Файл больше 5 МБ");
    const ext = detectImage(buf);
    if (!ext) throw new HttpError(415, "Поддерживаются изображения PNG, JPEG, WebP и GIF");

    const userDir = path.join(opts.storage.uploadsDir, req.user.sub);
    await mkdir(userDir, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(path.join(userDir, name), buf);
    return reply.code(201).send({ url: `/uploads/${req.user.sub}/${name}` });
  });
}
