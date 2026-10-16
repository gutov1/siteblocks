import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guards';

/**
 * Маршруты приложения. loadComponent — ленивая загрузка: код страницы скачивается
 * только когда пользователь на нее переходит, поэтому первая загрузка быстрее (PER-1).
 */
export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dashboard/dashboard-page').then((m) => m.DashboardPage),
    title: 'Мои сайты — SiteBlocks',
  },
  {
    path: 'sites/:siteId/edit',
    canActivate: [authGuard],
    loadComponent: () => import('./features/editor/editor-page').then((m) => m.EditorPage),
    title: 'Редактор — SiteBlocks',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
    title: 'Вход — SiteBlocks',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register-page').then((m) => m.RegisterPage),
    title: 'Регистрация — SiteBlocks',
  },
  { path: '**', redirectTo: '' },
];
