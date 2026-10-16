import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";

/** SEC-2: после 5 неудачных попыток входа учетная запись блокируется на 15 минут. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export class AuthError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  plan: { code: string; name: string; maxSites: number | null; customDomain: boolean; exportAllowed: boolean };
}

export function createAuthService(prisma: PrismaClient) {
  async function toPublicUser(userId: string): Promise<PublicUser> {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        subscriptions: { where: { status: "active" }, include: { plan: true }, orderBy: { startedAt: "desc" }, take: 1 },
      },
    });
    const plan = user.subscriptions[0]?.plan;
    if (!plan) throw new AuthError(500, "У пользователя нет активного тарифа");
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      plan: {
        code: plan.code,
        name: plan.name,
        maxSites: plan.maxSites,
        customDomain: plan.customDomain,
        exportAllowed: plan.exportAllowed,
      },
    };
  }

  /** UC-1: регистрация с тарифом «Старт» по умолчанию. */
  async function register(input: { email: string; password: string; name?: string }): Promise<PublicUser> {
    const email = input.email.trim().toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) throw new AuthError(409, "Пользователь с таким e-mail уже зарегистрирован");

    const startPlan = await prisma.plan.findUnique({ where: { code: "start" } });
    if (!startPlan) throw new AuthError(500, "Тариф «Старт» не найден: выполните npm run db:seed");

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: input.name?.trim() || null,
        subscriptions: { create: { planId: startPlan.id } },
      },
    });
    return toPublicUser(user.id);
  }

  async function login(input: { email: string; password: string }): Promise<PublicUser> {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    const invalid = new AuthError(401, "Неверный e-mail или пароль");
    if (!user) throw invalid;
    if (user.status === "blocked") throw new AuthError(403, "Учетная запись заблокирована");
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AuthError(423, `Слишком много попыток входа. Повторите через ${LOCK_MINUTES} минут`);
    }

    const ok = await argon2.verify(user.passwordHash, input.password);
    if (!ok) {
      const failed = user.failedLogins + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLogins: lock ? 0 : failed,
          lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      throw invalid;
    }

    if (user.failedLogins > 0 || user.lockedUntil) {
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    }
    return toPublicUser(user.id);
  }

  return { register, login, toPublicUser };
}

export type AuthService = ReturnType<typeof createAuthService>;
