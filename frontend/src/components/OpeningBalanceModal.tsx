import { useState, type FormEvent } from "react";
import { api } from "../api";
import { cn } from "../lib/cn";
import { apiErrorMessage, money, todayInput } from "../lib/format";
import type { AccountBalance } from "../types";
import { CurrencyInput, fromCents, toCents } from "./CurrencyInput";
import { DatePicker } from "./DatePicker";
import { Modal } from "./Modal";

const inputClass =
  "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-finn-forest focus:bg-white focus:ring-4 focus:ring-finn-lime/30";

interface OpeningBalanceModalProps {
  current: AccountBalance;
  onClose: () => void;
  onSaved: (balance: AccountBalance) => void;
}

/** O valor de partida da conta. Não é receita: só define de onde o saldo começa a contar. */
export function OpeningBalanceModal({ current, onClose, onSaved }: OpeningBalanceModalProps) {
  const opening = current.openingBalance;
  // Sem saldo inicial, sugere o saldo que a tela mostra hoje, para o ajuste partir dele.
  const start = opening ?? current.balance;
  const [cents, setCents] = useState(() => toCents(Math.abs(start)));
  const [negative, setNegative] = useState(start < 0);
  const [date, setDate] = useState(current.openingBalanceDate ?? todayInput());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (request: () => Promise<{ data: AccountBalance }>) => {
    setError("");
    setSaving(true);
    try {
      const response = await request();
      onSaved(response.data);
      onClose();
    } catch (requestError) {
      setError(apiErrorMessage(requestError, "Não foi possível salvar o saldo."));
      setSaving(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (date > todayInput()) {
      setError("A data do saldo não pode estar no futuro.");
      return;
    }
    const value = fromCents(cents) * (negative ? -1 : 1);
    void save(() => api.put<AccountBalance>("/dashboard/balance", { value, date }));
  };

  return (
    <Modal title="Ajustar saldo em conta" onClose={onClose}>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <p className="text-sm leading-6 text-slate-600">
          Informe quanto havia na conta no começo do dia escolhido. Receitas e despesas de conta a
          partir dessa data entram no saldo; compras no cartão de crédito ficam de fora.
        </p>
        <CurrencyInput
          label="Saldo inicial"
          className={cn(inputClass, "text-lg font-semibold")}
          cents={cents}
          onChange={setCents}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={negative}
            onChange={(event) => setNegative(event.target.checked)}
          />
          Saldo negativo
        </label>
        <div className="block text-sm font-semibold text-slate-700">
          A partir de
          <div className="mt-1 font-normal">
            <DatePicker name="date" label="Data do saldo inicial" value={date} onChange={setDate} />
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          {opening !== null && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(() => api.delete<AccountBalance>("/dashboard/balance"))}
              className="mr-auto rounded-full px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
              title={`Remove o saldo inicial de ${money(opening)} e soma todo o histórico`}
            >
              Remover saldo inicial
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-finn-forest px-6 py-3 text-sm font-semibold text-white transition hover:bg-finn-navy disabled:opacity-60"
          >
            {saving ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
