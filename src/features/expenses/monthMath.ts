import { isSameMonth } from 'date-fns';
import type { Account, CategoryBudget, Expense } from '../../db/config';
import { hasBalance } from '../../db/accountBalances';
import { isPaidInMonth as isPaidIn } from '../../db/paymentStatus';

// Cálculos del mes a partir de los gastos que devuelve getExpensesByMonth.
// Son los mismos que hacía ExpenseList antes del rediseño.

// La regla de pagado vive en la capa de datos para que la previsión use exactamente la misma
export { paymentRecordFor as paymentFor, isPaidInMonth as isPaidIn } from '../../db/paymentStatus';

export interface AccountBucket {
  key: number | 'none';
  name: string;
  color: string;
  total: number;
  paid: number;
  pending: number;
  balance?: number;
}

export interface BudgetRow {
  category: string;
  spent: number;
  limit: number;
  pct: number;
  isOver: boolean;
}

export interface MonthSummary {
  total: number;
  paid: number;
  pending: number;
  paidCount: number;
  pendingCount: number;
  paidPct: number;
  realBalance: number;
  projectedBalance: number;
  buckets: AccountBucket[];
  budgets: BudgetRow[];
  categories: string[];
}

export const NO_ACCOUNT_COLOR = '#8D8D95';

export function summarizeMonth(
  expenses: Expense[],
  month: Date,
  balance: { amount: number; monthlyIncome: number } | null,
  accounts: Account[],
  budgets: CategoryBudget[]
): MonthSummary {
  const isCurrent = isSameMonth(month, new Date());
  const accountsById = new Map<number, Account>(
    accounts.filter((a): a is Account & { id: number } => a.id != null).map((a) => [a.id, a])
  );

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const paid = expenses.reduce((s, e) => (isPaidIn(e, month) ? s + e.amount : s), 0);
  const pending = total - paid;
  const paidCount = expenses.filter((e) => isPaidIn(e, month)).length;

  // Balance real = saldo actual − pendientes (solo en el mes en curso)
  // Proyectado = en el mes en curso igual al real; en otros meses, ingresos − gastos del mes
  let realBalance = 0;
  let projectedBalance = 0;
  if (balance) {
    realBalance = balance.amount - (isCurrent ? pending : 0);
    projectedBalance = isCurrent ? realBalance : balance.monthlyIncome - total;
  }

  // Gasto agrupado por cuenta (incluye «Sin cuenta»)
  type Agg = { total: number; paid: number };
  const totals = new Map<number | 'none', Agg>();
  let hasNone = false;
  for (const e of expenses) {
    const key = e.accountId != null && accountsById.has(e.accountId) ? e.accountId : 'none';
    if (key === 'none') hasNone = true;
    const agg = totals.get(key) || { total: 0, paid: 0 };
    agg.total += e.amount;
    if (isPaidIn(e, month)) agg.paid += e.amount;
    totals.set(key, agg);
  }
  // Las cuentas con saldo aparecen siempre, aunque no tengan gastos este mes
  for (const acc of accounts) {
    if (acc.id != null && hasBalance(acc) && !totals.has(acc.id)) totals.set(acc.id, { total: 0, paid: 0 });
  }
  const buckets: AccountBucket[] = [];
  for (const acc of accounts) {
    if (acc.id != null && totals.has(acc.id)) {
      const agg = totals.get(acc.id)!;
      buckets.push({ key: acc.id, name: acc.name, color: acc.color, total: agg.total, paid: agg.paid, pending: agg.total - agg.paid, balance: acc.balance });
    }
  }
  if (hasNone) {
    const agg = totals.get('none')!;
    buckets.push({ key: 'none', name: 'Sin cuenta', color: NO_ACCOUNT_COLOR, total: agg.total, paid: agg.paid, pending: agg.total - agg.paid });
  }

  const categories = Array.from(new Set(expenses.map((e) => e.category)));
  const budgetRows = categories
    .map((category) => {
      const limit = budgets.find((b) => b.category === category)?.monthlyBudget ?? 0;
      const spent = expenses.filter((e) => e.category === category).reduce((s, e) => s + e.amount, 0);
      return {
        category,
        spent,
        limit,
        pct: limit > 0 ? Math.min((spent / limit) * 100, 100) : 0,
        isOver: limit > 0 && spent > limit,
      };
    })
    .filter((row) => row.limit > 0);

  return {
    total,
    paid,
    pending,
    paidCount,
    pendingCount: expenses.length - paidCount,
    paidPct: total > 0 ? Math.round((paid / total) * 100) : 0,
    realBalance,
    projectedBalance,
    buckets,
    budgets: budgetRows,
    categories,
  };
}
