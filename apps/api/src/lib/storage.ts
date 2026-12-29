import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Папка со встроенными изображениями шаблонов (раздаётся по /uploads/templates/…). */
export const TEMPLATE_ASSETS_DIR = fileURLToPath(new URL("../../assets/templates", import.meta.url));

/**
 * Файловое хранилище платформы. Локально — папка apps/api/storage, при развертывании ее
 * можно заменить объектным хранилищем, совместимым с S3 (SI-5), не меняя остальной код.
 *
 *   uploads/<userId>/<файл>   изображения пользователей
 *   sites/<siteId>/           файлы опубликованной версии сайта
 *   exports/<jobId>.zip       архивы экспорта
 */
export class Storage {
  readonly root: string;

  constructor(dir: string) {
    this.root = path.resolve(dir);
  }

  get uploadsDir(): string {
    return path.join(this.root, "uploads");
  }

  siteDir(siteId: string): string {
    return path.join(this.root, "sites", siteId);
  }

  get sitesRoot(): string {
    return path.join(this.root, "sites");
  }

  exportPath(jobId: string): string {
    return path.join(this.root, "exports", `${jobId}.zip`);
  }

  /** Абсолютный путь к файлу по адресу /uploads/<user>/<file> или /uploads/templates/<pack>/<file>. */
  uploadPathFromUrl(url: string): string | null {
    const tmpl = /^\/uploads\/templates\/([a-z0-9-]+)\/([a-z0-9-]+\.(?:png|jpg|webp|gif))$/.exec(url);
    if (tmpl) return path.join(TEMPLATE_ASSETS_DIR, tmpl[1]!, tmpl[2]!);
    const m = /^\/uploads\/([0-9a-f-]{36})\/([0-9a-f-]{36}\.(?:png|jpg|webp|gif))$/.exec(url);
    return m ? path.join(this.uploadsDir, m[1]!, m[2]!) : null;
  }

  async ensure(): Promise<void> {
    await Promise.all(
      [this.uploadsDir, this.sitesRoot, path.join(this.root, "exports"), TEMPLATE_ASSETS_DIR].map((d) => mkdir(d, { recursive: true })),
    );
  }
}
