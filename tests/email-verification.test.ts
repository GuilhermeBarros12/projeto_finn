import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { sentEmails } from "../src/lib/mailer";
import { prisma } from "../src/lib/prisma";
import { authPost, resetDatabase, sessionCookieFrom, signIn } from "./helpers";

const email = "nova@finn.test";
const password = "senha-segura-123";

/** Caminho do link do último e-mail, para chamar a API sem passar pela tela. */
const lastLink = (): string => {
  const match = sentEmails.at(-1)?.text.match(/https?:\/\/\S+/);
  if (!match) throw new Error("Nenhum link no e-mail.");
  const url = new URL(match[0]);
  return `${url.pathname}${url.search}`;
};

beforeEach(async () => {
  sentEmails.length = 0;
  await resetDatabase();
});

describe("confirmação de e-mail", () => {
  it("o cadastro envia o link e não abre sessão", async () => {
    const response = await authPost("/sign-up/email", {
      name: "Nova",
      email,
      password,
      callbackURL: "/",
    });

    expect(response.status).toBe(200);
    expect(response.body.token).toBeNull();
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe(email);
    expect(sentEmails[0]?.subject).toContain("Confirme");
  });

  it("recusa o login antes da confirmação e manda outro link", async () => {
    await authPost("/sign-up/email", { name: "Nova", email, password });
    sentEmails.length = 0;

    const { response } = await signIn(email, password);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("EMAIL_NOT_VERIFIED");
    expect(sentEmails).toHaveLength(1);
  });

  it("o link confirma o e-mail, abre a sessão e volta para a tela", async () => {
    await authPost("/sign-up/email", { name: "Nova", email, password, callbackURL: "/" });

    const response = await request(app).get(lastLink());

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/");
    expect(sessionCookieFrom(response)).toContain("finn.session_token=");
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerified).toBe(true);
    expect((await signIn(email, password)).response.status).toBe(200);
  });

  it("link adulterado volta para a tela com o motivo", async () => {
    await authPost("/sign-up/email", { name: "Nova", email, password, callbackURL: "/" });

    const response = await request(app).get(lastLink().replace(/token=[^&]+/, "token=invalido"));

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/?error=INVALID_TOKEN");
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerified).toBe(false);
  });
});
