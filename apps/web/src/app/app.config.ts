import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeRu from '@angular/common/locales/ru';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

/**
 * Конфигурация приложения: какие сервисы Angular доступны через inject().
 * Запросы идут на тот же адрес (/api проксируется на сервер, см. proxy.conf.json),
 * поэтому браузер сам отправляет cookie сессии — отдельный перехватчик не нужен.
 */
// русская локаль: числа «12 384», даты «16.10.2026» (ТЗ, раздел 4 — локализация)
registerLocaleData(localeRu);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    { provide: LOCALE_ID, useValue: 'ru' },
  ],
};
