import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { format, getDaysInMonth, isSameDay, isSameMonth, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarCheck } from 'lucide-react';
import type { Account, Expense } from '../../db/config';
import { isPaidIn } from './monthMath';
import { dueDate, upcomingPayments } from '../insights/insights';
import ExpenseRow from './ExpenseRow';
import { Card, EmptyState, Money, Section, Skeleton } from '../../ui';
import { cn } from '../../lib/cn';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}k` : Math.round(n).toLocaleString('es-ES'));

// Calendario del mes: qué se cobra cada día. Toca un día para ver y marcar sus pagos.
export default function PaymentCalendar({
  month,
  expenses,
  accounts,
  loading,
  onToggle,
  onOpen,
}: {
  month: Date;
  expenses: Expense[];
  accounts: Account[];
  loading: boolean;
  onToggle: (e: Expense) => void;
  onOpen: (e: Expense) => void;
}) {
  const today = new Date();
  const isCurrent = isSameMonth(month, today);
  const [selected, setSelected] = useState<number | null>(null);
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const byDay = useMemo(() => {
    const map = new Map<number, Expense[]>();
    for (const e of expenses) {
      const day = dueDate(e, month).getDate();
      map.set(day, [...(map.get(day) ?? []), e]);
    }
    return map;
  }, [expenses, month]);

  // Día seleccionado por defecto: hoy (mes en curso) o el primer día con pagos
  useEffect(() => {
    if (isCurrent) setSelected(today.getDate());
    else setSelected([...byDay.keys()].sort((a, b) => a - b)[0] ?? 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month.getFullYear(), month.getMonth()]);

  if (loading) return <Skeleton className="h-[360px] rounded-[24px]" />;

  const first = startOfMonth(month);
  const offset = (first.getDay() + 6) % 7; // lunes primero
  const days = getDaysInMonth(month);
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const { overdue, soon } = isCurrent ? upcomingPayments(expenses, month, today) : { overdue: [], soon: [] };
  const weekTotal = soon.reduce((s, p) => s + p.expense.amount, 0);
  const next = soon[0];
  const dayList = (selected && byDay.get(selected)) || [];
  const selectedDate = selected ? new Date(month.getFullYear(), month.getMonth(), selected) : null;

  return (
    <div className="flex flex-col gap-6">
      {isCurrent && (
        <Card className="p-4">
          {soon.length === 0 && overdue.length === 0 ? (
            <p className="text-[14px] text-fg-2">No tienes pagos pendientes en los próximos 7 días.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="text-[13px] font-medium text-fg-3">Próximos 7 días</div>
              <div className="flex items-baseline gap-2">
                <Money value={weekTotal} className="text-[26px] font-bold tracking-tight" />
                <span className="text-[13px] text-fg-3">
                  en {soon.length} {soon.length === 1 ? 'pago' : 'pagos'}
                </span>
              </div>
              {next && (
                <p className="text-[13.5px] text-fg-2">
                  {isSameDay(next.date, today) ? 'Hoy' : `El ${format(next.date, 'EEEE d', { locale: es })}`} pasa{' '}
                  <Money value={next.expense.amount} className="font-semibold" /> de {next.expense.description}
                </p>
              )}
              {overdue.length > 0 && (
                <p className="text-[13px] font-semibold text-neg">
                  {overdue.length} {overdue.length === 1 ? 'pago atrasado' : 'pagos atrasados'} ·{' '}
                  <Money value={overdue.reduce((s, p) => s + p.expense.amount, 0)} tone="inherit" />
                </p>
              )}
            </div>
          )}
        </Card>
      )}

      <Card className="p-3 sm:p-4">
        <div className="grid grid-cols-7 gap-1 pb-1.5 text-center text-[11.5px] font-semibold text-fg-3">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, i) => {
            if (day === null) return <span key={`e${i}`} />;
            const list = byDay.get(day) ?? [];
            const pending = list.filter((e) => !isPaidIn(e, month));
            const pendingTotal = pending.reduce((s, e) => s + e.amount, 0);
            const isToday = isCurrent && day === today.getDate();
            const past = isCurrent && day < today.getDate();
            const tone = list.length === 0 ? null : pending.length === 0 ? 'paid' : past ? 'late' : 'pending';
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelected(day)}
                aria-pressed={selected === day}
                aria-label={`${day}: ${list.length} ${list.length === 1 ? 'pago' : 'pagos'}`}
                className={cn(
                  'relative flex h-[54px] flex-col items-center justify-start gap-0.5 rounded-xl pt-1.5 transition-colors',
                  selected === day ? 'bg-fg text-bg' : 'hover:bg-card-2',
                  isToday && selected !== day && 'ring-2 ring-fg ring-inset'
                )}
              >
                <span className={cn('tabular text-[13.5px] font-semibold', past && selected !== day && 'text-fg-3')}>{day}</span>
                {tone && (
                  <span
                    className={cn(
                      'tabular rounded-md px-1 text-[10px] leading-[15px] font-bold',
                      selected === day
                        ? 'bg-bg/20 text-bg'
                        : tone === 'paid'
                          ? 'bg-pos-soft text-pos'
                          : tone === 'late'
                            ? 'bg-neg-soft text-neg'
                            : 'bg-warn-soft text-warn'
                    )}
                  >
                    {tone === 'paid' ? '✓' : compact(pendingTotal)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11.5px] text-fg-3">
          <Legend className="bg-warn" label="Pendiente" />
          <Legend className="bg-neg" label="Atrasado" />
          <Legend className="bg-pos" label="Pagado" />
        </div>
      </Card>

      {selectedDate && (
        <Section title={format(selectedDate, "EEEE d 'de' MMMM", { locale: es }).replace(/^./, (c) => c.toUpperCase())}>
          <Card className="overflow-hidden">
            {dayList.length === 0 ? (
              <EmptyState className="py-6" icon={<CalendarCheck />} title="Nada que pagar este día" />
            ) : (
              <div className="divide-y divide-line">
                <AnimatePresence initial={false}>
                  {dayList.map((e) => (
                    <ExpenseRow
                      key={e.id}
                      expense={e}
                      paid={isPaidIn(e, month)}
                      showDate={false}
                      account={e.accountId != null ? accountsById.get(e.accountId) : undefined}
                      onToggle={() => onToggle(e)}
                      onOpen={() => onOpen(e)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </Card>
        </Section>
      )}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2 rounded-full', className)} />
      {label}
    </span>
  );
}
