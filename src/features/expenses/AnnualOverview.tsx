import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { eachMonthOfInterval, endOfYear, format, isSameMonth, startOfYear } from 'date-fns';
import { es } from 'date-fns/locale';
import { getCurrentBalance, getExpensesByMonth } from '../../db';
import { formatCurrency } from '../../utils/formatters';
import { categoryStyle } from '../../lib/categories';
import { DB_TYPE_CHANGED, EXPENSES_CHANGED, useEvents } from '../../lib/events';
import { usePrivacy } from '../../contexts/PrivacyContext';
import { useThemeMode } from '../../lib/theme';
import { Card, CategoryIcon, Money, ProgressBar, Section, Skeleton } from '../../ui';
import { cn } from '../../lib/cn';

interface MonthData {
  total: number;
  totalPaid: number;
  byCategory: Record<string, number>;
  byCategoryPaid: Record<string, number>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Eje de la gráfica: 900 €, 1,5 mil…
const axisLabel = (v: number) =>
  Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mil` : `${v.toLocaleString('es-ES')} €`;

// Resumen del año en curso. Cálculos iguales que antes del rediseño.
export default function AnnualOverview() {
  const [year] = useState(() => new Date());
  const months = useMemo(() => eachMonthOfInterval({ start: startOfYear(year), end: endOfYear(year) }), [year]);
  const [data, setData] = useState<Record<string, MonthData>>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [balance, setBalance] = useState<{ amount: number; monthlyIncome: number } | null>(null);
  const [selected, setSelected] = useState<string[]>(() => months.map((m) => format(m, 'yyyy-MM')));
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { privacyMode } = usePrivacy();
  const { resolved } = useThemeMode();

  const load = useCallback(async () => {
    try {
      const monthly: Record<string, MonthData> = {};
      const all = new Set<string>();
      for (const month of months) {
        const key = format(month, 'yyyy-MM');
        const list = await getExpensesByMonth(month);
        monthly[key] = { total: 0, totalPaid: 0, byCategory: {}, byCategoryPaid: {} };
        list.forEach((expense) => {
          const { category, amount } = expense;
          all.add(category);
          const record = expense.paymentHistory?.find((r) => format(new Date(r.date), 'yyyy-MM') === key);
          const isPaid = record?.isPaid || false;
          monthly[key].total += amount;
          if (isPaid) monthly[key].totalPaid += amount;
          monthly[key].byCategory[category] = (monthly[key].byCategory[category] || 0) + amount;
          if (isPaid) monthly[key].byCategoryPaid[category] = (monthly[key].byCategoryPaid[category] || 0) + amount;
        });
      }
      setCategories(Array.from(all));
      setData(monthly);
      setBalance(await getCurrentBalance());
    } catch (error) {
      console.error('Error loading expenses:', error);
    } finally {
      setLoading(false);
    }
  }, [months]);

  useEffect(() => {
    load();
  }, [load]);
  useEvents({ window: [DB_TYPE_CHANGED], document: [EXPENSES_CHANGED] }, load);

  const toggleMonth = (key: string) => setSelected((prev) => (prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]));

  const filteredTotal = (category?: string) =>
    selected.reduce((acc, key) => {
      if (category) return acc + (data[key]?.byCategory?.[category] || 0);
      return acc + Object.values(data[key]?.byCategory || {}).reduce((s, a) => s + a, 0);
    }, 0);

  // Balance real del mes (misma regla que antes: 0 si todo está pagado)
  const realBalance = (month: Date) => {
    const key = format(month, 'yyyy-MM');
    const m = data[key] || { total: 0, totalPaid: 0 };
    if (m.total === m.totalPaid) return 0;
    const pending = m.total - m.totalPaid;
    return balance?.amount ? (isSameMonth(month, new Date()) ? balance.amount - pending : balance.monthlyIncome - pending) : 0;
  };
  const projectedBalance = (key: string) => {
    const m = data[key] || { total: 0 };
    return balance?.monthlyIncome ? balance.monthlyIncome - m.total : 0;
  };

  const totalPaid = selected.reduce((acc, key) => acc + (data[key]?.totalPaid || 0), 0);
  const totalProjected = selected.reduce((acc, key) => acc + projectedBalance(key), 0);
  const totalReal = selected.reduce((acc, key) => {
    const month = months.find((m) => format(m, 'yyyy-MM') === key);
    return month ? acc + realBalance(month) : acc;
  }, 0);
  const grandTotal = filteredTotal();

  const chartData = months.map((month) => {
    const key = format(month, 'yyyy-MM');
    const included = selected.includes(key);
    return {
      key,
      name: cap(format(month, 'MMM', { locale: es }).replace('.', '')),
      total: included ? data[key]?.total || 0 : 0,
      pagado: included ? data[key]?.totalPaid || 0 : 0,
    };
  });

  const colors = resolved === 'dark' ? { total: '#3A3A42', paid: '#C8F169', grid: 'rgba(255,255,255,0.06)', text: '#6E6E78' } : { total: '#D9D9D3', paid: '#84CC16', grid: 'rgba(10,10,10,0.06)', text: '#8D8D95' };

  const categoryRows = categories
    .map((c) => ({ category: c, total: filteredTotal(c) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  const maxCategory = categoryRows[0]?.total ?? 0;

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 rounded-[24px]" />
        <Skeleton className="h-64 rounded-[24px]" />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-6">
      <Section title={`Resumen ${format(year, 'yyyy')}`} subtitle={`${selected.length} de ${months.length} meses incluidos · toca un mes para excluirlo`}>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {months.map((m) => {
            const key = format(m, 'yyyy-MM');
            const on = selected.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleMonth(key)}
                className={cn(
                  'h-10 rounded-xl text-[12.5px] font-semibold transition-all active:scale-95',
                  on ? 'bg-fg text-bg' : 'bg-card-2 text-fg-3 line-through decoration-1'
                )}
              >
                {cap(format(m, 'MMM', { locale: es }).replace('.', ''))}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            { label: 'Total gastos', value: grandTotal },
            { label: 'Total pagado', value: totalPaid, tone: 'pos' as const },
            { label: 'Balance real', value: totalReal, tone: totalReal < 0 ? ('neg' as const) : undefined },
            { label: 'Proyectado', value: totalProjected, tone: totalProjected < 0 ? ('neg' as const) : undefined },
          ].map((s) => (
            <Card key={s.label} className="p-4">
              <div className="text-[12.5px] font-medium text-fg-3">{s.label}</div>
              <Money value={s.value} animated tone={s.tone ?? 'default'} className="mt-1 block text-[20px] font-bold" />
            </Card>
          ))}
        </div>
      </Section>

      <Section
        title="Gastos por mes"
        action={
          <div className="flex items-center gap-3 text-[12px] font-medium text-fg-3">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: colors.total }} /> Total
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: colors.paid }} /> Pagado
            </span>
          </div>
        }
      >
        <Card className="px-2 pt-5 pb-3">
          {chartData.some((d) => d.total > 0) ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={2} margin={{ left: -8, right: 6, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={colors.grid} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: colors.text, fontSize: 10 }} tickMargin={8} height={30} interval={0} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    tick={{ fill: colors.text, fontSize: 11 }}
                    tickFormatter={(v: number) => (privacyMode ? '•••' : axisLabel(v))}
                  />
                  <Tooltip
                    cursor={{ fill: colors.grid, radius: 8 }}
                    content={({ active, payload, label }) =>
                      active && payload?.length ? (
                        <div className="rounded-2xl border border-line bg-card px-3 py-2 text-[12.5px] shadow-float">
                          <div className="mb-1 font-semibold">{label}</div>
                          {payload.map((p) => (
                            <div key={String(p.dataKey)} className="flex items-center gap-2 text-fg-2">
                              <span className="size-2 rounded-full" style={{ background: p.color }} />
                              {p.dataKey === 'total' ? 'Total' : 'Pagado'}
                              <span className="ml-auto pl-3 font-semibold text-fg">{privacyMode ? '•••••' : formatCurrency(Number(p.value))}</span>
                            </div>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  <Bar dataKey="total" fill={colors.total} radius={[6, 6, 6, 6]} maxBarSize={14} />
                  <Bar dataKey="pagado" fill={colors.paid} radius={[6, 6, 6, 6]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-[13.5px] text-fg-3">Aún no hay gastos este año</p>
          )}
        </Card>
      </Section>

      {categoryRows.length > 0 && (
        <Section title="Por categoría" subtitle="Total de los meses incluidos">
          <Card className="divide-y divide-line overflow-hidden">
            {categoryRows.map((r) => (
              <div key={r.category} className="flex items-center gap-3 px-4 py-3">
                <CategoryIcon category={r.category} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="truncate text-[14.5px] font-semibold">{r.category}</span>
                    <Money value={r.total} className="text-[14.5px] font-semibold" />
                  </div>
                  <div className="flex items-center gap-2">
                    <ProgressBar value={maxCategory > 0 ? (r.total / maxCategory) * 100 : 0} color={categoryStyle(r.category).color} height={5} />
                    <span className="tabular w-10 shrink-0 text-right text-[11.5px] font-medium text-fg-3">
                      {grandTotal > 0 ? Math.round((r.total / grandTotal) * 100) : 0}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </Section>
      )}

      <Section title="Detalle por mes" subtitle="Toca un mes para ver sus categorías">
        <Card className="divide-y divide-line overflow-hidden">
          {months.map((m) => {
            const key = format(m, 'yyyy-MM');
            const d = data[key];
            const on = selected.includes(key);
            const open = expanded === key;
            const real = on ? realBalance(m) : 0;
            const projected = on ? projectedBalance(key) : 0;
            return (
              <div key={key} className={cn(!on && 'opacity-45')}>
                <button type="button" onClick={() => setExpanded(open ? null : key)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-card-2/60">
                  <div className="w-24 shrink-0">
                    <div className="text-[14.5px] font-semibold">{cap(format(m, 'MMMM', { locale: es }))}</div>
                    {isSameMonth(m, new Date()) && <div className="text-[11px] font-semibold text-accent-ink">Mes actual</div>}
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <Money value={d?.total || 0} className="block text-[14.5px] font-semibold" />
                    <div className="text-[12px] text-fg-3">
                      pagado <Money value={d?.totalPaid || 0} tone="muted" />
                    </div>
                  </div>
                  <ChevronDown className={cn('size-4 shrink-0 text-fg-3 transition-transform', open && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="flex flex-col gap-2 bg-card-2/50 px-4 py-3 text-[13.5px]">
                        {Object.keys(d?.byCategory || {}).length === 0 ? (
                          <span className="text-fg-3">Sin gastos</span>
                        ) : (
                          Object.entries(d!.byCategory)
                            .sort((a, b) => b[1] - a[1])
                            .map(([c, v]) => (
                              <div key={c} className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 text-fg-2">
                                  <span className="size-2 rounded-full" style={{ background: categoryStyle(c).color }} />
                                  {c}
                                </span>
                                <Money value={v} className="font-medium" />
                              </div>
                            ))
                        )}
                        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-line pt-2">
                          <div>
                            <div className="text-[11.5px] text-fg-3">Balance real</div>
                            <Money value={real} tone={real < 0 ? 'neg' : 'default'} className="font-semibold" />
                          </div>
                          <div>
                            <div className="text-[11.5px] text-fg-3">Proyectado</div>
                            <Money value={projected} tone={projected < 0 ? 'neg' : 'default'} className="font-semibold" />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </Card>
      </Section>
    </motion.div>
  );
}
