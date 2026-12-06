import { z } from "zod";
import { calendarDay } from "../lib/dates";
import { calendarDateSchema, signedMoneySchema } from "./common.schema";

export const dashboardPeriodSchema = z.object({
  // Função, não constante: o padrão precisa ser recalculado a cada requisição.
  month: z.coerce
    .number()
    .int()
    .min(1)
    .max(12)
    .default(() => calendarDay(new Date()).getUTCMonth() + 1),
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(() => calendarDay(new Date()).getUTCFullYear()),
  categoryId: z.uuid().optional(),
  origin: z.enum(["ACCOUNT", "CREDIT_CARD"]).optional(),
  type: z.enum(["INCOME", "EXPENSE"]).default("EXPENSE"),
});

export type DashboardPeriodInput = z.infer<typeof dashboardPeriodSchema>;

export const openingBalanceSchema = z.object({
  value: signedMoneySchema,
  // Função: "hoje" precisa ser recalculado a cada requisição, no fuso do aplicativo.
  date: calendarDateSchema.refine((date) => date <= calendarDay(new Date()), {
    message: "A data do saldo não pode estar no futuro.",
  }),
});

export type OpeningBalanceInput = z.infer<typeof openingBalanceSchema>;
