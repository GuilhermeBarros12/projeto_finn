export type TransactionType = "INCOME" | "EXPENSE";

export interface Category {
  id: string;
  userId?: string | null;
  code: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  status: boolean;
}

export interface Transaction {
  id: string;
  categoryId: string;
  type: TransactionType;
  description: string;
  value: string | number;
  date: string;
  paymentMethod: string;
  category: Pick<Category, "id" | "name" | "icon" | "color">;
  cardId: string | null;
  card: { id: string; name: string } | null;
  installmentGroupId: string | null;
  installmentNumber: number | null;
  installmentCount: number | null;
  recurrenceId: string | null;
}

export interface Card {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  isDefault: boolean;
  status: boolean;
  datesConfirmedAt: string | null;
}

export type InvoiceStatus = "CLOSED" | "OPEN" | "FUTURE";

export interface InvoiceRef {
  year: number;
  month: number;
}

export interface InvoiceSummary {
  ref: InvoiceRef;
  start: string;
  end: string;
  closingDate: string;
  dueDate: string;
  status: InvoiceStatus;
  total: number;
  transactionsCount: number;
}

export interface Invoice extends InvoiceSummary {
  card: Pick<Card, "id" | "name" | "closingDay" | "dueDay">;
  transactions: Transaction[];
}

export interface CardOverview {
  card: Pick<Card, "id" | "name" | "closingDay" | "dueDay" | "isDefault" | "datesConfirmedAt">;
  current: InvoiceSummary;
  next: InvoiceSummary;
}

export interface EndingRecurrence {
  id: string;
  description: string;
  value: number;
  type: TransactionType;
  lastDate: string;
  /** Data final escolhida no cadastro; nula quando a série não tem fim. */
  endDate: string | null;
  cardName: string | null;
}

export interface Summary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
}

/** Saldo acumulado da conta: não inclui compras no cartão nem lançamentos futuros. */
export interface AccountBalance {
  balance: number;
  openingBalance: number | null;
  openingBalanceDate: string | null; // AAAA-MM-DD
}

export interface CategoryTotal {
  category: Pick<Category, "id" | "name" | "icon" | "color">;
  total: number;
  transactionsCount: number;
}

export interface OriginTotals {
  account: number;
  creditCard: number;
}

export type GoalType = "SAVINGS" | "SPENDING_LIMIT";
export type GoalStatus = "IN_PROGRESS" | "COMPLETED" | "EXPIRED";

export interface Goal {
  id: string;
  title: string;
  type: GoalType;
  targetValue: string | number;
  dueDate: string;
  status: GoalStatus;
  categoryId: string | null;
  category: { id: string; name: string; status: boolean } | null;
  currentValue: number;
  progress: number;
}

export interface AgentMessage {
  role: "user" | "assistant";
  content: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
