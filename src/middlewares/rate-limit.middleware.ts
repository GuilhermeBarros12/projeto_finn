import type { Request } from "express";
import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { env } from "../config/env";
import { AppError } from "../lib/app-error";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_MINUTE = 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

const createLimiter = (windowMs: number, limit: number, options: Partial<Options> = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, _response, next) => {
      next(new AppError("Muitas tentativas. Aguarde alguns minutos e tente novamente.", 429));
    },
    ...options,
  });

/** O e-mail do corpo, normalizado; sem ele, o IP. */
const emailKey = (request: Request): string => {
  const body: unknown = request.body;
  const email =
    typeof body === "object" && body !== null && "email" in body && typeof body.email === "string"
      ? body.email.trim().toLowerCase().slice(0, 254)
      : "";
  return email ? `email:${email}` : ipKeyGenerator(request.ip ?? "sem-ip");
};

/**
 * Conta apenas falhas, por e-mail: quem acerta a senha não consome a cota. Por IP não serviria,
 * porque atrás da Vercel todo mundo chega com o mesmo, e uma pessoa errando a senha travaria o
 * login de todas as outras.
 */
export const loginLimiter = createLimiter(FIFTEEN_MINUTES, env.LOGIN_RATE_LIMIT_MAX, {
  keyGenerator: emailKey,
  skipSuccessfulRequests: true,
});
/** Cada cadastro dispara um e-mail de confirmação: limite por endereço, como na redefinição. */
export const signupLimiter = createLimiter(ONE_HOUR, env.LOGIN_RATE_LIMIT_MAX, {
  keyGenerator: emailKey,
});
/**
 * Cada pedido de redefinição dispara um e-mail. Os limites são por endereço, para ninguém encher a
 * caixa de outra pessoa: por IP não serviria, porque atrás da Vercel todo mundo tem o mesmo.
 * Este é o intervalo mínimo: um pedido por minuto.
 */
export const passwordResetCooldown = createLimiter(ONE_MINUTE, 1, {
  keyGenerator: emailKey,
  handler: (_request, _response, next) => {
    next(new AppError("Aguarde 1 minuto antes de pedir outro link.", 429));
  },
});
/** E o teto por hora, para quem espera o minuto e insiste. */
export const passwordResetLimiter = createLimiter(ONE_HOUR, env.LOGIN_RATE_LIMIT_MAX, {
  keyGenerator: emailKey,
});
/**
 * Teto geral por IP dos cadastros, dos pedidos e das trocas de senha, contra quem varre muitos
 * endereços. Atrás da Vercel vale para todo mundo junto, por isso é folgado.
 */
export const authIpLimiter = createLimiter(ONE_HOUR, env.LOGIN_RATE_LIMIT_MAX * 10);

/** Por pessoa, não por IP: cada pergunta tem custo na API da Anthropic. */
export const agentLimiter = createLimiter(ONE_HOUR, env.AGENT_RATE_LIMIT_MAX, {
  keyGenerator: (request) => request.userId ?? "sem-usuario",
});
