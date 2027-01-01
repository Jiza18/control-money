import { subMonths } from 'date-fns';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { Expense } from '../../db/config';
import { monthName } from '../../lib/dates';
import { categoryShortLabel } from '../../lib/categories';
import { Card, CategoryIcon, Money, Section } from '../../ui';
import { cn } from '../../lib/cn';
import { compareMonths, notableChanges } from './insights';

// Gasto por categoría frente al mes anterior («a estas alturas» si es el mes en curso)
export default function ComparisonCard({ month, expenses, previous, limit = 4 }: { month: Date; expenses: Expense[]; previous: Expense[] | null; limit?: number }) {
  if (!previous || previous.length === 0 || expenses.length === 0) return null;
  const cmp = compareMonths(expenses, previous, month);
  const changes = notableChanges(cmp).slice(0, limit);
  const prevName = monthName(subMonths(month, 1));
  const diff = cmp.current - cmp.previous;
  const pct = cmp.previous > 0 ? Math.round((diff / cmp.previous) * 100) : null;
  const same = Math.abs(diff) < 1;

  return (
    <Section title={`Frente a ${prevName}`} subtitle={cmp.partial ? `Hasta el día ${cmp.cutoffDay} en los dos meses` : 'Mes completo'}>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 p-4">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-5',
              same ? 'bg-card-2 text-fg-2' : diff > 0 ? 'bg-neg-soft text-neg' : 'bg-pos-soft text-pos'
            )}
          >
            {diff > 0 ? <TrendingUp /> : <TrendingDown />}
          </span>
          <p className="text-[14px] leading-snug text-fg-2">
            {same ? (
              <>Vas igual que en {prevName}.</>
            ) : (
              <>
                {cmp.partial ? 'Llevas' : 'Gastaste'} <Money value={Math.abs(diff)} tone={diff > 0 ? 'neg' : 'pos'} className="font-bold" />{' '}
                {diff > 0 ? 'más' : 'menos'} que {cmp.partial ? 'a estas alturas de' : 'en'} {prevName}
                {pct !== null && <span className="text-fg-3"> ({diff > 0 ? '+' : ''}{pct} %)</span>}.
              </>
            )}
          </p>
        </div>
        {changes.length > 0 && (
          <div className="divide-y divide-line border-t border-line">
            {changes.map((c) => (
              <div key={c.category} className="flex items-center gap-3 px-4 py-2.5">
                <CategoryIcon category={c.category} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{categoryShortLabel(c.category)}</span>
                  <span className="block text-[12px] text-fg-3">
                    <Money value={c.current} tone="inherit" /> · antes <Money value={c.previous} tone="inherit" />
                  </span>
                </span>
                <span className={cn('tabular shrink-0 text-[13.5px] font-bold', c.diff > 0 ? 'text-neg' : 'text-pos')}>
                  {c.pct === null ? 'Nuevo' : `${c.diff > 0 ? '+' : ''}${c.pct} %`}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Section>
  );
}
