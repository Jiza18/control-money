import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Account, Balance, CategoryBudget, Expense } from '../../db/config';
import { getCurrentBalance, getExpensesByMonth } from '../../db';
import { getAllBudgets } from '../../db/budgetServices';
import { getAllAccounts } from '../../db/accountsService';
import { ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT } from '../../db/accountBalances';
import { BALANCE_UPDATED, DB_TYPE_CHANGED, EXPENSES_CHANGED, useEvents } from '../../lib/events';
import { summarizeMonth } from './monthMath';
import { togglePayment } from './expenseActions';

// Datos de un mes (gastos, saldo, cuentas y presupuestos) con recarga ante cambios.
// Tras la primera carga, las recargas son silenciosas (sin skeletons).
export function useMonthExpenses(month: Date) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;

  const loadExpenses = useCallback(async () => {
    const id = ++request.current;
    try {
      const list = await getExpensesByMonth(month);
      if (id === request.current) setExpenses(list);
    } catch (error) {
      console.error('Error loading expenses:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey]);

  const loadBalanceAndAccounts = useCallback(async () => {
    try {
      const [b, a] = await Promise.all([getCurrentBalance(), getAllAccounts()]);
      setBalance(b ?? null);
      setAccounts(a);
    } catch (error) {
      console.error('Error loading balance/accounts:', error);
    }
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([
      loadExpenses(),
      loadBalanceAndAccounts(),
      getAllBudgets().then(setBudgets).catch((e) => console.error('Error loading budgets:', e)),
    ]);
  }, [loadExpenses, loadBalanceAndAccounts]);

  useEffect(() => {
    setLoading(true);
    loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  useEvents({ window: [DB_TYPE_CHANGED], document: [EXPENSES_CHANGED, BALANCE_UPDATED] }, loadAll);
  useEvents({ window: [ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT] }, loadBalanceAndAccounts);

  const summary = useMemo(
    () => summarizeMonth(expenses, month, balance, accounts, budgets),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, monthKey, balance, accounts, budgets]
  );

  const toggle = useCallback(
    async (expense: Expense) => {
      try {
        const result = await togglePayment(expense, month, accounts);
        if (result === 'reload') await loadAll();
        else setExpenses((prev) => prev.map((e) => (e.id === expense.id ? result : e)));
      } catch (error) {
        console.error('Error updating expense payment status:', error);
        await loadExpenses();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthKey, accounts, loadAll, loadExpenses]
  );

  const replace = useCallback((expense: Expense) => {
    setExpenses((prev) => prev.map((e) => (e.id === expense.id ? expense : e)));
  }, []);

  return { expenses, balance, accounts, budgets, loading, summary, toggle, replace, reload: loadAll, reloadExpenses: loadExpenses };
}
