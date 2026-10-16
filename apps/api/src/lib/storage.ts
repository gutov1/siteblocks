import { mkdir } from "node:fs/promises";
import path from "node:path";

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

  /** Абсолютный путь к загруженному файлу по адресу вида /uploads/<user>/<file> (с защитой от выхода за папку). */
  uploadPathFromUrl(url: string): string | null {
    const m = /^\/uploads\/([0-9a-f-]{36})\/([0-9a-f-]{36}\.(?:png|jpg|webp|gif))$/.exec(url);
    return m ? path.join(this.uploadsDir, m[1]!, m[2]!) : null;
  }

  async ensure(): Promise<void> {
    await Promise.all(
      [this.uploadsDir, this.sitesRoot, path.join(this.root, "exports")].map((d) => mkdir(d, { recursive: true })),
    );
  }
}
