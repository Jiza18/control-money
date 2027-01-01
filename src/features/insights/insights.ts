import { addDays, getDaysInMonth, isSameDay, isSameMonth, startOfDay } from 'date-fns';
import type { Expense } from '../../db/config';
import { isPaidInMonth, paymentRecordFor } from '../../db/paymentStatus';

const round2 = (value: number) => Math.round(value * 100) / 100;

// ---------- Cuánto puedes gastar al día ----------

export interface DailyAllowance {
  daysLeft: number; // Días que quedan del mes, hoy incluido
  perDay: number; // Lo que puedes gastar cada día hasta fin de mes (calculado al empezar el día)
  spentToday: number; // Gastos puntuales pagados hoy
  leftToday: number; // perDay − spentToday (negativo = te has pasado)
  spentThisMonth: number; // Gastos puntuales pagados del mes (día a día)
}

// `free` es lo que te quedará a fin de mes (saldo − pendientes), que ya tiene restado lo que
// has gastado hoy si se descontó de una cuenta. Para que el «por día» no baje con cada café,
// se calcula con el dinero que tenías al empezar el día.
export function dailyAllowance(expenses: Expense[], free: number, today: Date = new Date()): DailyAllowance {
  const daysLeft = getDaysInMonth(today) - today.getDate() + 1;
  let spentToday = 0;
  let deductedToday = 0;
  let spentThisMonth = 0;
  for (const e of expenses) {
    if (e.frequency !== 'one-time' || e.savingsGoalId) continue;
    const date = new Date(e.date);
    if (!isSameMonth(date, today) || !isPaidInMonth(e, today)) continue;
    spentThisMonth += e.amount;
    if (!isSameDay(date, today)) continue;
    spentToday += e.amount;
    if (paymentRecordFor(e, today)?.deductedFrom != null) deductedToday += e.amount;
  }
  const startOfDayFree = free + deductedToday;
  const perDay = startOfDayFree > 0 ? round2(startOfDayFree / daysLeft) : 0;
  return {
    daysLeft,
    perDay,
    spentToday: round2(spentToday),
    leftToday: round2(perDay - spentToday),
    spentThisMonth: round2(spentThisMonth),
  };
}

// ---------- Calendario de pagos ----------

// Día del mes en que toca un gasto (el de su fecha, ajustado a los días del mes)
export function dueDate(expense: Expense, month: Date): Date {
  const day = Math.min(new Date(expense.date).getDate(), getDaysInMonth(month));
  return new Date(month.getFullYear(), month.getMonth(), day);
}

export interface UpcomingPayment {
  expense: Expense;
  date: Date;
  overdue: boolean;
}

// Pendientes del mes: atrasados (su día ya pasó) y los de los próximos `days` días, por fecha
export function upcomingPayments(expenses: Expense[], month: Date, today: Date = new Date(), days = 7) {
  const start = startOfDay(today);
  const limit = addDays(start, days);
  const overdue: UpcomingPayment[] = [];
  const soon: UpcomingPayment[] = [];
  for (const e of expenses) {
    if (isPaidInMonth(e, month)) continue;
    const date = dueDate(e, month);
    if (date < start) overdue.push({ expense: e, date, overdue: true });
    else if (date < limit) soon.push({ expense: e, date, overdue: false });
  }
  const byDate = (a: UpcomingPayment, b: UpcomingPayment) => a.date.getTime() - b.date.getTime() || b.expense.amount - a.expense.amount;
  return { overdue: overdue.sort(byDate), soon: soon.sort(byDate) };
}

// ---------- Comparación con el mes anterior ----------

export interface CategoryChange {
  category: string;
  current: number;
  previous: number;
  diff: number;
  pct: number | null; // null si el mes anterior fue 0
}

export interface MonthComparison {
  partial: boolean; // true si se compara «a estas alturas» (mes en curso)
  cutoffDay: number;
  current: number;
  previous: number;
  changes: CategoryChange[]; // Ordenadas por diferencia absoluta
}

// En el mes en curso, los gastos puntuales cuentan solo hasta hoy en ambos meses (para comparar
// a estas alturas); los recurrentes cuentan enteros. El ahorro no es gasto y no entra.
export function compareMonths(current: Expense[], previous: Expense[], month: Date, today: Date = new Date()): MonthComparison {
  const partial = isSameMonth(month, today);
  const cutoffDay = partial ? today.getDate() : 31;
  const totals = (list: Expense[]) => {
    const map = new Map<string, number>();
    for (const e of list) {
      if (e.category === 'Ahorro' || e.savingsGoalId) continue;
      if (e.frequency === 'one-time' && new Date(e.date).getDate() > cutoffDay) continue;
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return map;
  };
  const cur = totals(current);
  const prev = totals(previous);
  const categories = new Set([...cur.keys(), ...prev.keys()]);
  const changes: CategoryChange[] = [...categories]
    .map((category) => {
      const c = round2(cur.get(category) ?? 0);
      const p = round2(prev.get(category) ?? 0);
      return { category, current: c, previous: p, diff: round2(c - p), pct: p > 0 ? Math.round(((c - p) / p) * 100) : null };
    })
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const sum = (m: Map<string, number>) => round2([...m.values()].reduce((s, v) => s + v, 0));
  return { partial, cutoffDay, current: sum(cur), previous: sum(prev), changes };
}

// Cambios que merecen contarse: al menos 5 € y un 10 % (o categoría nueva)
export const notableChanges = (c: MonthComparison) =>
  c.changes.filter((x) => Math.abs(x.diff) >= 5 && (x.pct === null ? x.current > 0 : Math.abs(x.pct) >= 10));

// ---------- Gastos fijos del año ----------

export interface RecurringItem {
  expense: Expense; // Datos del gasto (importe del primer mes en que aparece)
  yearTotal: number; // Lo que pagarás en los próximos 12 meses
  months: number; // Cuántos de esos meses se cobra
  monthly: number; // yearTotal / 12
  endsIn?: Date; // Último mes, si termina dentro de los 12 meses (préstamos con duración)
}

// `byMonth[i]` son los gastos del mes `start + i`, tal como los da getExpensesByMonth
export function recurringOverview(byMonth: Expense[][], start: Date) {
  const items = new Map<number, RecurringItem & { last: number }>();
  byMonth.forEach((list, i) => {
    for (const e of list) {
      if (e.frequency === 'one-time' || e.id == null || e.savingsGoalId || e.category === 'Ahorro') continue;
      const it = items.get(e.id);
      if (it) {
        it.yearTotal += e.amount;
        it.months += 1;
        it.last = i;
      } else {
        items.set(e.id, { expense: e, yearTotal: e.amount, months: 1, monthly: 0, last: i });
      }
    }
  });
  const list: RecurringItem[] = [...items.values()]
    .map(({ last, ...it }) => ({
      ...it,
      yearTotal: round2(it.yearTotal),
      monthly: round2(it.yearTotal / 12),
      endsIn: it.expense.duration && last < byMonth.length - 1 ? new Date(start.getFullYear(), start.getMonth() + last, 1) : undefined,
    }))
    .sort((a, b) => b.yearTotal - a.yearTotal);
  const yearTotal = round2(list.reduce((s, x) => s + x.yearTotal, 0));
  return { items: list, yearTotal, monthly: round2(yearTotal / 12) };
}
