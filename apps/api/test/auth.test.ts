import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { createTestApp, sessionCookie } from "./helpers.js";

let app: FastifyInstance;
let prisma: PrismaClient;

beforeEach(async () => {
  if (app) await app.close();
  ({ app, prisma } = await createTestApp());
});

afterAll(async () => {
  await app.close();
});

const valid = { email: "Olga@Example.com", password: "secret123", name: "Ольга", consent: true };

function register(body: object = valid) {
  return app.inject({ method: "POST", url: "/api/auth/register", payload: body });
}

describe("UC-1 регистрация", () => {
  it("создает пользователя с тарифом «Старт» и открывает сессию", async () => {
    const res = await register();
    expect(res.statusCode).toBe(201);
    expect(res.json().user).toMatchObject({ email: "olga@example.com", name: "Ольга", plan: { code: "start" } });

    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: sessionCookie(res) } });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe("olga@example.com");
  });

  it("хранит пароль только в виде хеша Argon2id (SEC-1)", async () => {
    await register();
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "olga@example.com" } });
    expect(user.passwordHash).not.toContain("secret123");
    expect(user.passwordHash.startsWith("$argon2id$")).toBe(true);
  });

  it("отклоняет повторный e-mail (FR1-2)", async () => {
    await register();
    const res = await register({ ...valid, email: "olga@example.com" });
    expect(res.statusCode).toBe(409);
  });

  it("проверяет требования к паролю и согласие (FR1-3, FR1-4)", async () => {
    const weak = await register({ ...valid, password: "onlyletters" });
    expect(weak.statusCode).toBe(400);
    expect(weak.json().fields.password).toMatch(/цифры/);

    const noConsent = await register({ ...valid, consent: false });
    expect(noConsent.statusCode).toBe(400);
    expect(noConsent.json().fields.consent).toMatch(/согласие/);
  });
});

describe("вход и выход", () => {
  it("входит с верным паролем и отклоняет неверный", async () => {
    await register();
    const ok = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "olga@example.com", password: "secret123" },
    });
    expect(ok.statusCode).toBe(200);

    const bad = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "olga@example.com", password: "wrong123" },
    });
    expect(bad.statusCode).toBe(401);
  });

  it("блокирует вход на 15 минут после 5 неудачных попыток (SEC-2)", async () => {
    await register();
    const attempt = (password: string) =>
      app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "olga@example.com", password } });
    for (let i = 0; i < 5; i++) expect((await attempt("wrong123")).statusCode).toBe(401);
    expect((await attempt("secret123")).statusCode).toBe(423);
  });

  it("без сессии /me возвращает 401, после выхода cookie очищается", async () => {
    expect((await app.inject({ method: "GET", url: "/api/auth/me" })).statusCode).toBe(401);
    const res = await app.inject({ method: "POST", url: "/api/auth/logout" });
    expect(res.statusCode).toBe(200);
    expect(res.cookies.find((c) => c.name === "sb_session")?.value).toBe("");
  });
});
