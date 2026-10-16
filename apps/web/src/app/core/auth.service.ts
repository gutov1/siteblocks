import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ApiErrorBody, User } from './api.types';

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  consent: boolean;
}

/**
 * Сервис авторизации — единственное место, где хранится текущий пользователь.
 *
 * `providedIn: 'root'` означает, что Angular создает ОДИН экземпляр сервиса на все приложение
 * (синглтон), и любой компонент получает его через inject(AuthService).
 *
 * Состояние хранится в сигналах: компоненты, которые читают `user()`, автоматически
 * перерисовываются, когда значение меняется.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  /** Текущий пользователь; null — не авторизован. */
  readonly user = signal<User | null>(null);
  /** Производный сигнал: пересчитывается сам, когда меняется user. */
  readonly isLoggedIn = computed(() => this.user() !== null);

  /** Promise первой проверки сессии — guards ждут его, прежде чем решать, пускать ли на страницу. */
  private initialCheck: Promise<void> | null = null;

  /** Проверяет cookie сессии при старте приложения (GET /api/auth/me). */
  ensureLoaded(): Promise<void> {
    this.initialCheck ??= firstValueFrom(this.http.get<{ user: User }>('/api/auth/me'))
      .then((res) => this.user.set(res.user))
      .catch(() => this.user.set(null));
    return this.initialCheck;
  }

  /** Перечитать пользователя с сервера (например, после смены тарифа). */
  async refresh(): Promise<void> {
    const res = await firstValueFrom(this.http.get<{ user: User }>('/api/auth/me'));
    this.user.set(res.user);
  }

  async login(email: string, password: string): Promise<void> {
    const res = await firstValueFrom(this.http.post<{ user: User }>('/api/auth/login', { email, password }));
    this.user.set(res.user);
  }

  async register(data: RegisterData): Promise<void> {
    const res = await firstValueFrom(this.http.post<{ user: User }>('/api/auth/register', data));
    this.user.set(res.user);
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post('/api/auth/logout', {}));
    this.user.set(null);
  }
}

/** Достает из ошибки HTTP сообщение и ошибки полей в формате нашего API. */
export function readApiError(err: unknown): { message: string; fields: Record<string, string>; code?: string } {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as ApiErrorBody | null;
    if (err.status === 0) return { message: 'Не удалось связаться с сервером', fields: {} };
    return { message: body?.error ?? `Ошибка ${err.status}`, fields: body?.fields ?? {}, code: body?.code };
  }
  if (err instanceof Error) return { message: err.message, fields: {} };
  return { message: 'Неизвестная ошибка', fields: {} };
}
