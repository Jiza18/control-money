import { useCallback, useEffect, useMemo, useState } from 'react';
import { addMonths, format, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { Repeat } from 'lucide-react';
import type { Account, Expense } from '../../db/config';
import { getExpensesByMonth } from '../../db';
import { DB_TYPE_CHANGED, EXPENSES_CHANGED, useEvents } from '../../lib/events';
import { categoryShortLabel, categoryStyle, frequencyLabel } from '../../lib/categories';
import { recurringOverview } from '../insights/insights';
import { Card, CategoryIcon, Dot, EmptyState, Money, ProgressBar, Section, Skeleton } from '../../ui';

// Todo lo recurrente (suscripciones, recibos, préstamos) con lo que cuesta en los próximos 12 meses
export default function RecurringOverview({ accounts }: { accounts: Account[] }) {
  const [byMonth, setByMonth] = useState<Expense[][] | null>(null);
  const start = useMemo(() => startOfMonth(new Date()), []);

  const load = useCallback(() => {
    Promise.all(Array.from({ length: 12 }, (_, i) => getExpensesByMonth(addMonths(start, i))))
      .then(setByMonth)
      .catch((error) => console.error('Error loading recurring expenses:', error));
  }, [start]);

  useEffect(load, [load]);
  useEvents({ window: [DB_TYPE_CHANGED], document: [EXPENSES_CHANGED] }, load);

  const data = useMemo(() => (byMonth ? recurringOverview(byMonth, start) : null), [byMonth, start]);
  const groups = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, typeof data.items>();
    for (const it of data.items) map.set(it.expense.category, [...(map.get(it.expense.category) ?? []), it]);
    return [...map.entries()]
      .map(([category, items]) => ({ category, items, total: items.reduce((s, x) => s + x.yearTotal, 0) }))
      .sort((a, b) => b.total - a.total);
  }, [data]);

  if (!data) return <Skeleton className="h-64 rounded-[24px]" />;
  if (data.items.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Repeat />} title="No tienes gastos recurrentes" description="Los gastos mensuales, trimestrales o anuales aparecerán aquí con su coste al año." />
      </Card>
    );
  }

  const accountName = (id?: number) => accounts.find((a) => a.id === id);

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-5">
        <div className="text-[13px] font-medium text-fg-3">Lo fijo te cuesta al año</div>
        <Money value={data.yearTotal} animated splitDecimals className="mt-1 block text-[36px] leading-tight font-bold tracking-[-0.035em]" />
        <div className="mt-1 text-[13px] text-fg-3">
          <Money value={data.monthly} tone="muted" className="font-semibold" /> al mes de media · {data.items.length}{' '}
          {data.items.length === 1 ? 'gasto recurrente' : 'gastos recurrentes'}
        </div>
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-card-2" aria-hidden>
          {groups.map((g) => (
            <span key={g.category} style={{ width: `${(g.total / data.yearTotal) * 100}%`, background: categoryStyle(g.category).color }} />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg-3">
          {groups.map((g) => (
            <span key={g.category} className="inline-flex items-center gap-1.5">
              <Dot color={categoryStyle(g.category).color} />
              {categoryShortLabel(g.category)} {Math.round((g.total / data.yearTotal) * 100)}%
            </span>
          ))}
        </div>
      </Card>

      {groups.map((g) => (
        <Section key={g.category} title={categoryShortLabel(g.category)} action={<Money value={g.total} tone="muted" className="text-[13.5px] font-semibold" />}>
          <Card className="divide-y divide-line overflow-hidden">
            {g.items.map((it) => {
              const acc = accountName(it.expense.accountId);
              const day = new Date(it.expense.date).getDate();
              return (
                <div key={it.expense.id} className="flex items-center gap-3.5 px-4 py-3">
                  <CategoryIcon category={it.expense.category} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{it.expense.description}</span>
                    <span className="block truncate text-[12.5px] text-fg-3">
                      {frequencyLabel(it.expense.frequency)} · día {day}
                      {acc ? ` · ${acc.name}` : ''}
                      {it.endsIn ? ` · termina en ${format(it.endsIn, 'MMMM', { locale: es })}` : ''}
                    </span>
                    <ProgressBar value={(it.yearTotal / data.items[0].yearTotal) * 100} color={categoryStyle(it.expense.category).color} height={4} className="mt-2" />
                  </span>
                  <span className="shrink-0 text-right">
                    <Money value={it.yearTotal} className="block text-[15px] font-bold" />
                    <span className="block text-[11.5px] text-fg-3">
                      al año · <Money value={it.monthly} tone="inherit" />/mes
                    </span>
                  </span>
                </div>
              );
            })}
          </Card>
        </Section>
      ))}
    </div>
  );
}
