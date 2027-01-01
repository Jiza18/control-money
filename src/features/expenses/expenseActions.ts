import { isSameMonth } from 'date-fns';
import type { Account, Expense, PaymentRecord } from '../../db/config';
import { applyExpensePayment, hasAccountBalances } from '../../db/accountBalances';
import { toggleSavingsExpensePayment } from '../../db/savingsMovementsService';
import { isPaidInMonth, paymentRecordFor } from '../../db/paymentStatus';
import { updateExpense } from '../../db';
import { formatCurrency } from '../../utils/formatters';
import { toast } from 'sonner';

export type AmountScope = 'month' | 'forward';

// Nuevo importe de un gasto con alcance (misma lógica que antes del rediseño):
// - Puntual: cambia el importe.
// - Solo este mes: solo el registro del mes en paymentHistory.
// - Este mes y los siguientes: importe base + registros desde este mes.
export function buildAmountUpdate(expense: Expense, newAmount: number, scope: AmountScope, month: Date): Expense {
  const history: PaymentRecord[] = (expense.paymentHistory || []).map((r) => ({ ...r }));
  const curKey = month.getFullYear() * 12 + month.getMonth();

  const upsertMonth = (arr: PaymentRecord[]) => {
    const idx = arr.findIndex((r) => isSameMonth(new Date(r.date), month));
    if (idx >= 0) arr[idx] = { ...arr[idx], amount: newAmount };
    else arr.push({ date: month, isPaid: false, amount: newAmount });
    return arr;
  };

  if (expense.frequency === 'one-time') {
    return { ...expense, amount: newAmount, paymentHistory: upsertMonth(history) };
  }
  if (scope === 'month') {
    return { ...expense, paymentHistory: upsertMonth(history) };
  }
  const forward = history.map((r) => {
    const d = new Date(r.date);
    const k = d.getFullYear() * 12 + d.getMonth();
    return k >= curKey ? { ...r, amount: newAmount } : r;
  });
  return { ...expense, amount: newAmount, paymentHistory: upsertMonth(forward) };
}

export async function saveAmount(expense: Expense, newAmount: number, scope: AmountScope, month: Date) {
  const updated = buildAmountUpdate(expense, newAmount, scope, month);
  await updateExpense(updated);
  // En la vista del mes el importe mostrado es el del mes
  return { ...updated, amount: newAmount };
}

// Marca o desmarca un gasto como pagado en `month`.
// Devuelve el gasto actualizado para pintarlo sin recargar, o 'reload' si hay que recargar la lista.
export async function togglePayment(expense: Expense, month: Date, accounts: Account[]): Promise<Expense | 'reload'> {
  if (!expense.id) return 'reload';

  // Aporte mensual de una meta: pagarlo aporta a la meta (y descuenta del saldo); desmarcarlo lo deshace
  if (expense.savingsGoalId) {
    try {
      const result = await toggleSavingsExpensePayment(expense, month);
      if (result) {
        toast.success(
          result.paid
            ? `Aportados ${formatCurrency(result.amount)} a «${result.goal.name}»`
            : `Aportación a «${result.goal.name}» deshecha`
        );
        if (result.paid && !result.deducted && hasAccountBalances(accounts)) {
          toast.info('Asigna una cuenta con saldo a este gasto para que se descuente de ella');
        }
        return 'reload';
      }
    } catch (error) {
      console.error('Error updating savings contribution:', error);
      toast.error('No se pudo registrar la aportación');
      return 'reload';
    }
  }

  const existing = paymentRecordFor(expense, month);
  const history = [...(expense.paymentHistory || [])];
  const newStatus = !isPaidInMonth(expense, month);

  if (existing) {
    const index = history.findIndex((r) => isSameMonth(new Date(r.date), month));
    history[index] = {
      // Conserva la anotación de la cuenta descontada para poder devolverla al desmarcar
      ...existing,
      date: month,
      isPaid: newStatus,
      amount: existing.amount || expense.amount,
    };
  } else {
    history.push({ date: month, isPaid: newStatus, amount: expense.amount });
  }

  // Guarda el pago y descuenta del saldo de la cuenta del gasto (o devuelve lo descontado)
  const updated = await applyExpensePayment(
    {
      ...expense,
      isPaid: expense.frequency === 'one-time' ? newStatus : expense.isPaid,
      paymentHistory: history,
    },
    month,
    newStatus
  );
  return { ...expense, ...updated };
}
