import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

/**
 * Конфигурация приложения: какие сервисы Angular доступны через inject().
 * Запросы идут на тот же адрес (/api проксируется на сервер, см. proxy.conf.json),
 * поэтому браузер сам отправляет cookie сессии — отдельный перехватчик не нужен.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
  ],
};
