import { beforeEach, describe, expect, it } from "vitest";
import { addUtcDays, calendarDay } from "../src/lib/dates";
import { prisma } from "../src/lib/prisma";
import {
  api,
  createCard,
  createCategory,
  createTransaction,
  createUser,
  resetDatabase,
  type TestUser,
} from "./helpers";

let user: TestUser;
let expense: { id: string };
let income: { id: string };

const day = (offset: number): string =>
  addUtcDays(calendarDay(new Date()), offset).toISOString().slice(0, 10);

beforeEach(async () => {
  await resetDatabase();
  user = await createUser();
  expense = await createCategory(user.token);
  income = await createCategory(user.token, { name: "Salário", type: "INCOME" });
});

describe("saldo em conta", () => {
  it("começa em zero, sem saldo inicial", async () => {
    const response = await api(user.token).get("/api/dashboard/balance");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ balance: 0, openingBalance: null, openingBalanceDate: null });
  });

  it("soma receitas e tira despesas de conta de meses anteriores, sem erro de centavos", async () => {
    await createTransaction(user.token, income.id, {
      type: "INCOME",
      date: day(-90),
      value: "1000.10",
    });
    await createTransaction(user.token, expense.id, { date: day(-40), value: "0.20" });
    await createTransaction(user.token, expense.id, {
      date: day(0),
      value: "50.00",
      paymentMethod: "DEBIT_CARD",
    });

    const response = await api(user.token).get("/api/dashboard/balance");

    expect(response.body.balance).toBe(949.9);
  });

  it("deixa de fora compras no cartão e lançamentos com data futura", async () => {
    const card = await createCard(user.token);
    await createTransaction(user.token, expense.id, {
      date: day(-1),
      paymentMethod: "CREDIT_CARD",
      cardId: card.id,
    });
    await createTransaction(user.token, expense.id, { date: day(1) });

    const response = await api(user.token).get("/api/dashboard/balance");

    expect(response.body.balance).toBe(0);
  });

  it("parte do saldo inicial e ignora o que veio antes da data dele", async () => {
    await createTransaction(user.token, expense.id, { date: day(-10), value: 300 });
    await createTransaction(user.token, expense.id, { date: day(-5), value: 25 });
    await createTransaction(user.token, income.id, { type: "INCOME", date: day(0), value: 10 });

    const response = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: "2000.00", date: day(-5) });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      balance: 1985,
      openingBalance: 2000,
      openingBalanceDate: day(-5),
    });
  });

  it("aceita saldo inicial zero ou negativo", async () => {
    const negative = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: -150.5, date: day(0) });
    const zero = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: 0, date: day(0) });

    expect(negative.body.balance).toBe(-150.5);
    expect(zero.body.balance).toBe(0);
    expect(zero.body.openingBalance).toBe(0);
  });

  it("recusa data futura, mais de duas casas e valor fora do limite", async () => {
    const future = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: 10, date: day(1) });
    const cents = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: "10.123", date: day(0) });
    const huge = await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: "-99999999999999", date: day(0) });

    expect(future.status).toBe(400);
    expect(cents.status).toBe(400);
    expect(huge.status).toBe(400);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.openingBalance).toBeNull();
  });

  it("remove o saldo inicial e volta a somar todo o histórico", async () => {
    await createTransaction(user.token, expense.id, { date: day(-10), value: 300 });
    await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: 1000, date: day(0) });

    const response = await api(user.token).delete("/api/dashboard/balance");

    expect(response.body).toEqual({
      balance: -300,
      openingBalance: null,
      openingBalanceDate: null,
    });
  });

  it("não muda o resultado do mês", async () => {
    await api(user.token)
      .put("/api/dashboard/balance")
      .send({ value: 1000, date: day(0) });
    const today = calendarDay(new Date());

    const summary = await api(user.token).get(
      `/api/dashboard/summary?month=${today.getUTCMonth() + 1}&year=${today.getUTCFullYear()}`,
    );

    expect(summary.body.totalIncome).toBe(0);
  });
});
