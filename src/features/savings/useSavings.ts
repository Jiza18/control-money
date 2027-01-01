import { useCallback, useEffect, useState } from 'react';
import type { SavingsGoal, SavingsMovement } from '../../db/config';
import { getSavingsGoals } from '../../db';
import { getMovementsByGoal } from '../../db/savingsMovementsService';
import { BALANCE_CHANGED_EVENT } from '../../db/accountBalances';
import { DB_TYPE_CHANGED, EXPENSES_CHANGED, SAVINGS_CHANGED, useEvents } from '../../lib/events';

// Metas de ahorro y sus movimientos, recargados cuando cambian (también desde Gastos)
export function useSavings() {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [movementsByGoal, setMovementsByGoal] = useState<Record<number, SavingsMovement[]>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [g, m] = await Promise.all([getSavingsGoals(), getMovementsByGoal()]);
      setGoals(g);
      setMovementsByGoal(m);
    } catch (error) {
      console.error('Error cargando objetivos de ahorro', error);
    }
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  useEvents({ window: [DB_TYPE_CHANGED, SAVINGS_CHANGED, BALANCE_CHANGED_EVENT], document: [EXPENSES_CHANGED] }, load);

  return { goals, setGoals, movementsByGoal, setMovementsByGoal, loading, reload: load };
}
