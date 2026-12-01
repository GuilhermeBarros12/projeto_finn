import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Express } from "express";

let app: Express;

beforeAll(async () => {
  vi.stubEnv("SIGNUP_ALLOWED_EMAILS", "Dono@Finn.test, outra@finn.test");
  vi.resetModules();
  ({ app } = await import("../src/app.js"));
});

beforeEach(async () => {
  const { resetDatabase } = await import("./helpers.js");
  await resetDatabase();
});

const signup = (email: string) =>
  request(app)
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:5173")
    .send({ name: "Pessoa", email, password: "senha-segura-123" });

describe("cadastro restrito por e-mail", () => {
  it("aceita os e-mails da lista, sem diferenciar maiúsculas", async () => {
    expect((await signup("dono@finn.test")).status).toBe(200);
    expect((await signup("OUTRA@finn.test")).status).toBe(200);
  });

  it("não cria conta para outro e-mail, com a mesma resposta do cadastro aceito", async () => {
    const { prisma } = await import("../src/lib/prisma.js");
    const { sentEmails } = await import("../src/lib/mailer.js");
    sentEmails.length = 0;

    const response = await signup("estranho@finn.test");

    // Com a confirmação de e-mail, o Better Auth responde igual para não revelar quem pode entrar.
    expect(response.status).toBe(200);
    expect(response.body.token).toBeNull();
    expect(await prisma.user.count()).toBe(0);
    expect(sentEmails).toHaveLength(0);
  });
});
