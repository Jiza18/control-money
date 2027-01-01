import { isSameMonth } from 'date-fns';
import type { Expense, PaymentRecord } from './config';

// Registro de pago del gasto en ese mes (si lo hay)
export const paymentRecordFor = (expense: Expense, month: Date): PaymentRecord | undefined =>
  expense.paymentHistory?.find((record) => isSameMonth(new Date(record.date), month));

// Regla única de «pagado» para toda la app (vista mensual, anual, previsión y botón de pagar):
// manda el registro de ese mes; un gasto puntual sin registro usa su marca isPaid.
export function isPaidInMonth(expense: Expense, month: Date): boolean {
  const record = paymentRecordFor(expense, month);
  if (record) return Boolean(record.isPaid);
  return expense.frequency === 'one-time' && Boolean(expense.isPaid);
}
