import { z } from "zod";
import type { FastifyInstance, FastifyReply } from "fastify";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "../../plugins/auth.js";
import type { AuthService } from "./service.js";

/** FR1-3: пароль не короче 8 символов, содержит буквы и цифры. */
const Password = z
  .string()
  .min(8, "Пароль должен быть не короче 8 символов")
  .max(128)
  .regex(/[A-Za-zА-Яа-яЁё]/, "Пароль должен содержать буквы")
  .regex(/\d/, "Пароль должен содержать цифры");

const RegisterBody = z.object({
  email: z.email("Некорректный e-mail").max(254),
  password: Password,
  name: z.string().max(100).optional(),
  // FR1-4: согласие на обработку персональных данных (152-ФЗ)
  consent: z.literal(true, { error: "Необходимо согласие на обработку персональных данных" }),
});

const LoginBody = z.object({
  email: z.email("Некорректный e-mail"),
  password: z.string().min(1, "Введите пароль"),
});

export async function authRoutes(app: FastifyInstance, opts: { auth: AuthService; secureCookies: boolean }) {
  const { auth } = opts;

  async function startSession(reply: FastifyReply, userId: string) {
    const token = await reply.jwtSign({ sub: userId });
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: opts.secureCookies,
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
  }

  app.post("/register", async (request, reply) => {
    const body = RegisterBody.parse(request.body);
    const user = await auth.register(body);
    await startSession(reply, user.id);
    return reply.code(201).send({ user });
  });

  app.post("/login", async (request, reply) => {
    const body = LoginBody.parse(request.body);
    const user = await auth.login(body);
    await startSession(reply, user.id);
    return { user };
  });

  app.post("/logout", async (_request, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/me", { preHandler: app.authenticate }, async (request) => {
    return { user: await auth.toPublicUser(request.user.sub) };
  });
}
