export interface Plan {
  code: "start" | "business" | "pro";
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

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Ошибка ${res.status}`, data?.fields ?? {});
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>("GET", "/api/auth/me"),
  register: (body: { email: string; password: string; name?: string; consent: boolean }) =>
    request<{ user: User }>("POST", "/api/auth/register", body),
  login: (body: { email: string; password: string }) => request<{ user: User }>("POST", "/api/auth/login", body),
  logout: () => request<{ ok: true }>("POST", "/api/auth/logout"),
};
