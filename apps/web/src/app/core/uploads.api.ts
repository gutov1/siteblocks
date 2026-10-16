import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Загрузка изображений пользователя (multipart/form-data). Возвращает адрес файла вида /uploads/… */
@Injectable({ providedIn: 'root' })
export class UploadsApi {
  private readonly http = inject(HttpClient);

  async uploadImage(file: File): Promise<string> {
    if (file.size > 5 * 1024 * 1024) throw new Error('Файл больше 5 МБ');
    const form = new FormData();
    form.append('file', file);
    const res = await firstValueFrom(this.http.post<{ url: string }>('/api/uploads', form));
    return res.url;
  }
}
