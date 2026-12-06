import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { api } from "../api";
import DashboardPage from "./DashboardPage";

vi.mock("../api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

describe("DashboardPage", () => {
  it("não mostra R$ 0,00 como se fosse real quando o painel falha", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("falha"));
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar");
    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.queryByText(/R\$\s?0,00/)).toBeNull();
  });

  it("avisa a recorrência que está acabando e renova por 12 meses", async () => {
    vi.mocked(api.post).mockResolvedValue({});
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url === "/recurrences/ending") {
        return {
          data: {
            recurrences: [
              {
                id: "r1",
                description: "Netflix",
                value: 55,
                type: "EXPENSE",
                lastDate: "2099-01-10",
                endDate: null,
                cardName: null,
              },
            ],
          },
        };
      }
      if (url === "/dashboard/summary") {
        return { data: { totalIncome: 0, totalExpense: 0, netBalance: 0 } };
      }
      return { data: { data: [] } };
    }) as never);
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    expect(await screen.findByText(/Netflix termina em 01\/2099\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Renovar por 12 meses" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/recurrences/r1/renew"));
    await waitFor(() => expect(screen.queryByText(/Netflix termina/)).not.toBeInTheDocument());
  });

  it("mostra a série com data final que ainda tem meses e a que já passou do último lançamento", async () => {
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url === "/recurrences/ending") {
        const base = { value: 55, type: "EXPENSE", cardName: null };
        return {
          data: {
            recurrences: [
              {
                ...base,
                id: "r1",
                description: "Aluguel",
                lastDate: "2099-01-10",
                endDate: "2099-06-10",
              },
              { ...base, id: "r2", description: "Academia", lastDate: "2020-01-10", endDate: null },
            ],
          },
        };
      }
      if (url === "/dashboard/summary") {
        return { data: { totalIncome: 0, totalExpense: 0, netBalance: 0 } };
      }
      return { data: { data: [] } };
    }) as never);
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    expect(
      await screen.findByText("Aluguel tem lançamentos até 01/2099, mas vai até 06/2099."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lançar os próximos meses" })).toBeInTheDocument();
    expect(screen.getByText("Academia terminou em 01/2020.")).toBeInTheDocument();
  });

  it("'Deixar terminar' chama o encerramento", async () => {
    vi.mocked(api.patch).mockResolvedValue({});
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url === "/recurrences/ending") {
        return {
          data: {
            recurrences: [
              {
                id: "r2",
                description: "Academia",
                value: 90,
                type: "EXPENSE",
                lastDate: "2027-02-05",
                cardName: "Nubank",
              },
            ],
          },
        };
      }
      if (url === "/dashboard/summary") {
        return { data: { totalIncome: 0, totalExpense: 0, netBalance: 0 } };
      }
      return { data: { data: [] } };
    }) as never);
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    await userEvent.click(await screen.findByRole("button", { name: "Deixar terminar" }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/recurrences/r2/finish"));
  });

  it("dois cliques rápidos em Renovar geram um único POST", async () => {
    let finish: () => void = () => undefined;
    vi.mocked(api.post).mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve({}))) as never,
    );
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url === "/recurrences/ending") {
        return {
          data: {
            recurrences: [
              {
                id: "r3",
                description: "Aluguel",
                value: 1000,
                type: "EXPENSE",
                lastDate: "2027-01-10",
                cardName: null,
              },
            ],
          },
        };
      }
      if (url === "/dashboard/summary") {
        return { data: { totalIncome: 0, totalExpense: 0, netBalance: 0 } };
      }
      return { data: { data: [] } };
    }) as never);
    vi.mocked(api.post).mockClear();
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    const button = await screen.findByRole("button", { name: "Renovar por 12 meses" });
    await userEvent.dblClick(button);

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.queryByText(/Aluguel termina/)).not.toBeInTheDocument());
  });

  it("mostra o saldo em conta e grava o saldo inicial negativo", async () => {
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url === "/recurrences/ending") return { data: { recurrences: [] } };
      if (url === "/dashboard/summary") {
        return { data: { totalIncome: 0, totalExpense: 50, netBalance: -50 } };
      }
      if (url === "/dashboard/balance") {
        return { data: { balance: 1950, openingBalance: null, openingBalanceDate: null } };
      }
      return { data: { data: [] } };
    }) as never);
    vi.mocked(api.put).mockResolvedValue({
      data: { balance: -120.5, openingBalance: -120.5, openingBalanceDate: "2026-12-01" },
    });
    render(<DashboardPage categories={[]} onCategories={vi.fn()} />);

    expect(await screen.findByText(/1\.950,00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
    const input = screen.getByLabelText("Saldo inicial");
    await userEvent.clear(input);
    await userEvent.type(input, "12050");
    await userEvent.click(screen.getByLabelText("Saldo negativo"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith("/dashboard/balance", {
        value: -120.5,
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    );
    expect(await screen.findByText(/-R\$\s?120,50/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
