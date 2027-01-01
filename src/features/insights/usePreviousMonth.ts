import { useEffect, useState } from 'react';
import { subMonths } from 'date-fns';
import type { Expense } from '../../db/config';
import { getExpensesByMonth } from '../../db';
import { DB_TYPE_CHANGED, EXPENSES_CHANGED, useEvents } from '../../lib/events';

// Gastos del mes anterior a `month` (para comparar)
export function usePreviousMonthExpenses(month: Date) {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const key = `${month.getFullYear()}-${month.getMonth()}`;
  const load = () => {
    getExpensesByMonth(subMonths(month, 1))
      .then(setExpenses)
      .catch((error) => console.error('Error loading previous month:', error));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [key]);
  useEvents({ window: [DB_TYPE_CHANGED], document: [EXPENSES_CHANGED] }, load);
  return expenses;
}
