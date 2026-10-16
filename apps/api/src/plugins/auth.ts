import fp from "fastify-plugin";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import type { FastifyReply, FastifyRequest } from "fastify";

export const SESSION_COOKIE = "sb_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

/** Сессия хранится в httpOnly-cookie с JWT, недоступной скриптам страницы (защита от XSS, SEC-4). */
export default fp<{ secret: string }>(async (app, opts) => {
  await app.register(cookie);
  await app.register(jwt, {
    secret: opts.secret,
    cookie: { cookieName: SESSION_COOKIE, signed: false },
    sign: { expiresIn: SESSION_TTL_SECONDS },
  });

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Требуется авторизация" });
    }
  });
});
