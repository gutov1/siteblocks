/** Типы ответов API. Совпадают с тем, что возвращает сервер (apps/api/src/modules/auth/service.ts). */

export interface Plan {
  code: 'start' | 'business' | 'pro';
  name: string;
  maxSites: number | null;
  customDomain: boolean;
  exportAllowed: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string | null;
  plan: Plan;
}

/** Тело ответа с ошибкой: общее сообщение и ошибки по отдельным полям формы. */
export interface ApiErrorBody {
  error: string;
  fields?: Record<string, string>;
}
