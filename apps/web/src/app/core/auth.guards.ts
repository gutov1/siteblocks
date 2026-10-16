import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * Guard (страж маршрута) решает, можно ли открыть страницу.
 * Функциональный guard возвращает true (пустить) или UrlTree (перенаправить).
 *
 * Важно: inject() работает только синхронно, пока Angular выполняет функцию в «контексте
 * внедрения». После первого await этот контекст уже потерян, поэтому все зависимости
 * получаем в самом начале функции — до любых await.
 */

/** Пускает только авторизованных; остальных отправляет на /login. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureLoaded();
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login']);
};

/** Страницы входа и регистрации: авторизованного пользователя сразу отправляет в кабинет. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureLoaded();
  return auth.isLoggedIn() ? router.createUrlTree(['/']) : true;
};
