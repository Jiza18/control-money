import { differenceInCalendarDays } from 'date-fns';
import type { Expense } from './config';
import { getCurrentRepository } from './repositoryAdapter';
import { adjustAccountBalance, applyExpensePayment, hasBalance } from './accountBalances';
import { UNRECORDED_LABEL } from './movementsService';

// Gastos del día a día: se apuntan ya pagados y se descuentan de su cuenta al momento.

export interface FrequentExpense {
  description: string;
  category: string;
  accountId?: number;
  count: number;
  lastAmount: number;
}

// Los gastos puntuales que más repites (últimos 120 días), para usarlos como atajos
export async function getFrequentExpenses(limit = 8): Promise<FrequentExpense[]> {
  const repo = await getCurrentRepository();
  const now = new Date();
  const groups = new Map<string, FrequentExpense & { last: number; paid: boolean }>();
  for (const e of await repo.expenses.findAll()) {
    if (e.frequency !== 'one-time' || e.savingsGoalId || e.description === UNRECORDED_LABEL) continue;
    const date = new Date(e.date);
    const age = differenceInCalendarDays(now, date);
    if (age > 120 || age < 0) continue;
    const key = `${e.description.trim().toLocaleLowerCase('es')}|${e.category}|${e.accountId ?? ''}`;
    const g = groups.get(key);
    if (g) {
      g.count += 1;
      g.paid ||= e.isPaid;
      if (date.getTime() > g.last) {
        g.last = date.getTime();
        g.lastAmount = e.amount;
      }
    } else {
      groups.set(key, { description: e.description.trim(), category: e.category, accountId: e.accountId, count: 1, lastAmount: e.amount, last: date.getTime(), paid: e.isPaid });
    }
  }
  // Primero los que repites; si hay pocos, se completan con los pagados de los últimos 30 días
  const all = [...groups.values()];
  const repeated = all.filter((g) => g.count >= 2).sort((a, b) => b.count - a.count || b.last - a.last);
  const recent = all
    .filter((g) => g.count < 2 && g.paid && differenceInCalendarDays(now, new Date(g.last)) <= 30)
    .sort((a, b) => b.last - a.last);
  return [...repeated, ...recent]
    .slice(0, limit)
    .map((g) => ({ description: g.description, category: g.category, accountId: g.accountId, count: g.count, lastAmount: g.lastAmount }));
}

// Apunta un gasto puntual de hoy ya pagado; si la cuenta lleva saldo, se descuenta de ella.
export async function addQuickExpense(input: { amount: number; description: string; category: string; accountId?: number }): Promise<{ expense: Expense; deducted: boolean }> {
  const repo = await getCurrentRepository();
  const amount = Math.round(input.amount * 100) / 100;
  const now = new Date();
  const created = await repo.expenses.create({
    amount,
    category: input.category,
    description: input.description.trim() || input.category,
    date: now,
    frequency: 'one-time',
    isPaid: true,
    accountId: input.accountId,
    paymentHistory: [{ date: now, isPaid: true, amount }],
  });
  const saved = await applyExpensePayment(created, now, true);
  const deducted = saved.paymentHistory?.some((r) => r.deductedFrom != null) ?? false;
  return { expense: saved, deducted };
}

// Borra un gasto. Si es puntual y se descontó de una cuenta, devuelve el dinero a esa cuenta
// (en un recurrente no: sus meses pagados ya salieron de verdad del banco).
export async function deleteExpenseWithRefund(expense: Expense): Promise<void> {
  if (expense.id == null) return;
  const repo = await getCurrentRepository();
  const stored = (await repo.expenses.findById(expense.id)) ?? expense;
  await repo.expenses.delete(expense.id);
  if (stored.frequency !== 'one-time') return;
  for (const r of stored.paymentHistory ?? []) {
    if (r.deductedFrom == null || !r.deductedAmount) continue;
    const account = await repo.accounts.findById(r.deductedFrom);
    if (hasBalance(account)) await adjustAccountBalance(r.deductedFrom, r.deductedAmount);
  }
}
