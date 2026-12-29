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
    path: 'sites/:siteId/settings',
    canActivate: [authGuard],
    loadComponent: () => import('./features/site-settings/site-settings-page').then((m) => m.SiteSettingsPage),
    title: 'Настройки сайта — SiteBlocks',
  },
  {
    path: 'sites/:siteId/submissions',
    canActivate: [authGuard],
    loadComponent: () => import('./features/submissions/submissions-page').then((m) => m.SubmissionsPage),
    title: 'Заказы и заявки — SiteBlocks',
  },
  {
    path: 'billing',
    canActivate: [authGuard],
    loadComponent: () => import('./features/billing/billing-page').then((m) => m.BillingPage),
    title: 'Тарифы — SiteBlocks',
  },
  {
    path: 'billing/checkout/:paymentId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/billing/checkout-page').then((m) => m.CheckoutPage),
    title: 'Оплата — SiteBlocks',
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
