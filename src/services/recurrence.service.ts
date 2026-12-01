import type { Prisma, Recurrence } from "../../generated/prisma/client";
import { addMonthsKeepingDay } from "../lib/billing-calendar";
import { AppError } from "../lib/app-error";
import { calendarDay } from "../lib/dates";
import { prisma } from "../lib/prisma";
import { CardService } from "./card.service";
import { WITH_RELATIONS, type TransactionWithCategory } from "./transaction.service";

const RENEW_MONTHS = 12;
const WARNING_MONTHS = 2;
const NOT_FOUND = "Recorrência não encontrada.";

export interface EndingRecurrence {
  id: string;
  description: string;
  value: number;
  type: "INCOME" | "EXPENSE";
  lastDate: string;
  /** Data final escolhida no cadastro; nula quando a série não tem fim. */
  endDate: string | null;
  cardName: string | null;
}

type Tx = Prisma.TransactionClient;

const monthIndex = (date: Date): number => date.getUTCFullYear() * 12 + date.getUTCMonth();

/** Datas que ainda cabem na série depois do último lançamento, até 12 e sem passar do fim. */
const nextDates = (first: Date, last: Date, endDate: Date | null): Date[] => {
  const offset = monthIndex(last) - monthIndex(first);
  const dates: Date[] = [];
  for (let month = 1; month <= RENEW_MONTHS; month += 1) {
    const date = addMonthsKeepingDay(first, offset + month);
    if (endDate && date > endDate) break;
    dates.push(date);
  }
  return dates;
};

export class RecurrenceService {
  constructor(private readonly cardService = new CardService()) {}

  /**
   * Recorrências que ainda têm meses a lançar e cujo último lançamento cai nos próximos 2 meses,
   * ou já passou. Vale para as sem fim e para as com data final além dos 12 meses gerados.
   */
  async ending(userId: string): Promise<EndingRecurrence[]> {
    const today = calendarDay(new Date());
    const limit = addMonthsKeepingDay(today, WARNING_MONTHS);

    const recurrences = await prisma.recurrence.findMany({
      where: { userId, OR: [{ endDate: null }, { endDate: { gt: today } }] },
      include: {
        transactions: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          take: 1,
          include: { card: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    if (recurrences.length === 0) return [];

    // O dia do primeiro lançamento é a âncora das próximas datas.
    const firsts = await prisma.transaction.groupBy({
      by: ["recurrenceId"],
      where: { userId, recurrenceId: { in: recurrences.map(({ id }) => id) } },
      _min: { date: true },
    });
    const firstDates = new Map(firsts.map((row) => [row.recurrenceId, row._min.date]));

    return recurrences.flatMap((recurrence): EndingRecurrence[] => {
      const first = firstDates.get(recurrence.id);
      const last = recurrence.transactions[0];
      if (!first || !last || last.date > limit) return [];
      if (nextDates(first, last.date, recurrence.endDate).length === 0) return [];

      return [
        {
          id: recurrence.id,
          description: last.description,
          value: last.value.toNumber(),
          type: last.type,
          lastDate: last.date.toISOString().slice(0, 10),
          endDate: recurrence.endDate?.toISOString().slice(0, 10) ?? null,
          cardName: last.card?.name ?? null,
        },
      ];
    });
  }

  /**
   * Trava a série até o fim da transação: renovar e encerrar ao mesmo tempo, ou renovar duas
   * vezes num duplo clique, passam a acontecer um depois do outro.
   */
  private async lockOwned(tx: Tx, userId: string, recurrenceId: string): Promise<Recurrence> {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Recurrence" WHERE "id" = ${recurrenceId} AND "userId" = ${userId} FOR UPDATE
    `;
    if (locked.length === 0) throw new AppError(NOT_FOUND, 404);
    return tx.recurrence.findUniqueOrThrow({ where: { id: recurrenceId } });
  }

  private async firstAndLast(tx: Tx, userId: string, recurrenceId: string) {
    const [first, last] = await Promise.all([
      tx.transaction.findFirst({
        where: { recurrenceId, userId },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      }),
      tx.transaction.findFirst({
        where: { recurrenceId, userId },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
    ]);
    if (!first || !last) throw new AppError(NOT_FOUND, 404);
    return { first, last };
  }

  /**
   * Copia o último lançamento para os meses seguintes, ancorando no dia do primeiro: 12 meses, ou
   * menos quando a data final chega antes. Só vale para a série que está no aviso; a que já foi
   * renovada responde 409, o que barra o segundo pedido de um duplo clique ou de um retry.
   */
  async renew(userId: string, recurrenceId: string): Promise<TransactionWithCategory[]> {
    return prisma.$transaction(async (tx) => {
      const recurrence = await this.lockOwned(tx, userId, recurrenceId);
      const { first, last } = await this.firstAndLast(tx, userId, recurrence.id);

      const limit = addMonthsKeepingDay(calendarDay(new Date()), WARNING_MONTHS);
      if (last.date > limit) throw new AppError("Esta recorrência já foi renovada.", 409);

      const dates = nextDates(first.date, last.date, recurrence.endDate);
      if (dates.length === 0) {
        throw new AppError("Esta recorrência já chegou à data final.", 409);
      }

      const category = await tx.category.findFirst({
        where: { id: last.categoryId, status: true, OR: [{ userId: null }, { userId }] },
        select: { id: true },
      });
      if (!category) {
        throw new AppError(
          "A categoria desta recorrência foi desativada. Escolha outra antes de renovar.",
          422,
        );
      }

      if (last.cardId) await this.cardService.getUsableCard(userId, last.cardId);

      const created: TransactionWithCategory[] = [];
      for (const date of dates) {
        created.push(
          await tx.transaction.create({
            data: {
              userId,
              categoryId: last.categoryId,
              type: last.type,
              description: last.description,
              value: last.value,
              paymentMethod: last.paymentMethod,
              cardId: last.cardId,
              recurrenceId: recurrence.id,
              date,
            },
            include: WITH_RELATIONS,
          }),
        );
      }
      return created;
    });
  }

  /** Grava a data final no último lançamento, o que tira o aviso. Não apaga nada. */
  async finish(userId: string, recurrenceId: string): Promise<Recurrence> {
    return prisma.$transaction(async (tx) => {
      const recurrence = await this.lockOwned(tx, userId, recurrenceId);
      const { last } = await this.firstAndLast(tx, userId, recurrence.id);
      return tx.recurrence.update({ where: { id: recurrence.id }, data: { endDate: last.date } });
    });
  }
}
