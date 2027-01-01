import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { addMonths, isSameMonth, subMonths } from 'date-fns';
import { ArrowDownWideNarrow, ChevronLeft, ChevronRight, Plus, ReceiptText, Search, X } from 'lucide-react';
import type { Expense } from '../../db/config';
import { hasAccountBalances } from '../../db/accountBalances';
import { isFutureMonth } from '../../db/monthProjection';
import { categoryStyle } from '../../lib/categories';
import { monthLabel, monthName, monthTitle } from '../../lib/dates';
import { Button, Card, Chip, EmptyState, IconButton, Money, PageHeader, ProgressBar, Ring, Section, Segmented, Skeleton } from '../../ui';
import { useActions } from '../shell/ActionsContext';
import PayrollCard from '../home/PayrollCard';
import { useMonthExpenses } from './useMonthExpenses';
import { isPaidIn, type AccountBucket } from './monthMath';
import ExpenseRow from './ExpenseRow';
import ExpenseDetailSheet from './ExpenseDetailSheet';
import MonthForecast from './MonthForecast';
import PaymentCalendar from './PaymentCalendar';
import RecurringOverview from './RecurringOverview';
import ComparisonCard from '../insights/ComparisonCard';
import { usePreviousMonthExpenses } from '../insights/usePreviousMonth';
import MovementsSection from '../movements/MovementsSection';
import { cn } from '../../lib/cn';

// La vista anual trae la librería de gráficas: se carga solo cuando se abre
const AnnualOverview = lazy(() => import('./AnnualOverview'));

type SortKey = 'date' | 'name' | 'amount';
type View = 'monthly' | 'calendar' | 'recurring' | 'annual';
const sortLabels: Record<SortKey, string> = { date: 'Fecha', name: 'Nombre', amount: 'Importe' };

export default function ExpensesPage() {
  const location = useLocation();
  const navState = (location.state ?? {}) as { monthOffset?: number; account?: number };
  const { openExpenseForm, setViewMonth } = useActions();

  const [month, setMonth] = useState(() => addMonths(new Date(), navState.monthOffset ?? 0));
  const [direction, setDirection] = useState(0);
  const [view, setView] = useState<View>('monthly');
  const [category, setCategory] = useState<string | null>(null);
  const [account, setAccount] = useState<number | 'none' | null>(navState.account ?? null);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState<SortKey>('date');
  const [detail, setDetail] = useState<{ id: number; mode: 'view' | 'amount' } | null>(null);

  const { expenses, accounts, loading, summary, toggle, replace } = useMonthExpenses(month);
  const previous = usePreviousMonthExpenses(month);
  const showMonth = view === 'monthly' || view === 'calendar';

  useEffect(() => {
    setViewMonth(month);
    return () => setViewMonth(null);
  }, [month, setViewMonth]);

  const isCurrent = isSameMonth(month, new Date());
  const isForecast = isFutureMonth(month);
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const changeMonth = (delta: number) => {
    setDirection(delta);
    setMonth((m) => (delta > 0 ? addMonths(m, 1) : subMonths(m, 1)));
    // Al cambiar de mes se quita el filtro por cuenta para no quedar atascado en una cuenta sin gastos
    setAccount(null);
  };
  const goToday = () => {
    setDirection(isFutureMonth(month) ? -1 : 1);
    setMonth(new Date());
    setAccount(null);
  };

  const matchesAccount = (e: Expense) => {
    if (account === null) return true;
    const bucket = e.accountId != null && accountsById.has(e.accountId) ? e.accountId : 'none';
    return bucket === account;
  };

  const filtered = expenses
    .filter((e) => (category === null || e.category === category) && (search === '' || e.description.toLowerCase().includes(search.toLowerCase())) && matchesAccount(e))
    .sort((a, b) => {
      if (sort === 'name') return a.description.localeCompare(b.description);
      if (sort === 'amount') return b.amount - a.amount;
      return new Date(a.date).getDate() - new Date(b.date).getDate() || a.description.localeCompare(b.description);
    });
  const pendingList = filtered.filter((e) => !isPaidIn(e, month));
  const paidList = filtered.filter((e) => isPaidIn(e, month));
  const filteredTotal = filtered.reduce((s, e) => s + e.amount, 0);
  const hasFilters = category !== null || account !== null || search !== '';

  const showAccounts = accounts.length > 0 && summary.buckets.length > 0 && !isForecast;
  const detailExpense = detail ? expenses.find((e) => e.id === detail.id) ?? null : null;

  const rowFor = (e: Expense, paid: boolean) => (
    <ExpenseRow
      key={e.id}
      expense={e}
      paid={paid}
      account={e.accountId != null ? accountsById.get(e.accountId) : undefined}
      onToggle={() => toggle(e)}
      onOpen={() => e.id && setDetail({ id: e.id, mode: 'view' })}
      onAmount={() => e.id && setDetail({ id: e.id, mode: 'amount' })}
    />
  );

  return (
    <div>
      <PageHeader
        title="Gastos"
        actions={
          <>
            {view === 'monthly' && (
              <IconButton
                label={searchOpen ? 'Cerrar búsqueda' : 'Buscar'}
                variant="soft"
                onClick={() => {
                  setSearchOpen((o) => !o);
                  if (searchOpen) setSearch('');
                }}
              >
                {searchOpen ? <X /> : <Search />}
              </IconButton>
            )}
            <Button className="hidden lg:inline-flex" icon={<Plus />} onClick={() => openExpenseForm({ month })}>
              Añadir gasto
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Segmented
            ariaLabel="Tipo de vista"
            value={view}
            onChange={setView}
            options={[
              { value: 'monthly', label: 'Mes' },
              { value: 'calendar', label: 'Calendario' },
              { value: 'recurring', label: 'Fijos' },
              { value: 'annual', label: 'Año' },
            ]}
            className="sm:w-[420px]"
          />
          {showMonth && (
            <div className="flex h-11 flex-1 items-center justify-between gap-1 rounded-2xl bg-card-2 px-1 sm:max-w-xs">
              <IconButton label="Mes anterior" size="sm" onClick={() => changeMonth(-1)}>
                <ChevronLeft />
              </IconButton>
              <div className="relative flex h-full flex-1 items-center justify-center overflow-hidden" aria-live="polite">
                <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                  <motion.span
                    key={month.toISOString().slice(0, 7)}
                    custom={direction}
                    initial={{ opacity: 0, x: direction * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -24 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-2 text-[14.5px] font-semibold whitespace-nowrap"
                  >
                    {monthLabel(month)}
                    {!isCurrent && (
                      <button type="button" onClick={goToday} className="rounded-full bg-fg px-2 py-0.5 text-[11px] font-bold text-bg">
                        Hoy
                      </button>
                    )}
                  </motion.span>
                </AnimatePresence>
              </div>
              <IconButton label="Mes siguiente" size="sm" onClick={() => changeMonth(1)}>
                <ChevronRight />
              </IconButton>
            </div>
          )}
        </div>

        <AnimatePresence initial={false}>
          {searchOpen && view === 'monthly' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-fg-3" />
                <input
                  autoFocus
                  type="search"
                  aria-label="Buscar gastos por descripción"
                  placeholder="Buscar por descripción"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-12 w-full rounded-2xl border border-line bg-card pr-4 pl-11 text-[16px] outline-none placeholder:text-fg-3 focus:ring-4 focus:ring-accent-soft"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </PageHeader>

      {view === 'annual' ? (
        <Suspense fallback={<Skeleton className="h-64 rounded-[24px]" />}>
          <AnnualOverview />
        </Suspense>
      ) : view === 'recurring' ? (
        <RecurringOverview accounts={accounts} />
      ) : view === 'calendar' ? (
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={month.toISOString().slice(0, 7)}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -28 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          >
            <PaymentCalendar
              month={month}
              expenses={expenses}
              accounts={accounts}
              loading={loading}
              onToggle={toggle}
              onOpen={(e) => e.id && setDetail({ id: e.id, mode: 'view' })}
            />
          </motion.div>
        </AnimatePresence>
      ) : (
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={month.toISOString().slice(0, 7)}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -28 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-6"
          >
            {isCurrent && <PayrollCard month={month} />}

            {isForecast ? (
              <MonthForecast month={month} refreshKey={expenses.map((e) => `${e.id}:${e.amount}:${e.isPaid}:${e.accountId ?? ''}`).join('|')} />
            ) : (
              <MonthSummaryCard loading={loading} month={month} summary={summary} count={expenses.length} />
            )}

            {showAccounts && (
              <Section
                title="Por cuenta"
                subtitle={hasAccountBalances(accounts) && isCurrent ? 'Saldo y lo que te quedará al pagar lo pendiente' : 'Toca una cuenta para ver sus gastos'}
              >
                <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 no-scrollbar lg:mx-0 lg:grid lg:grid-cols-3 lg:px-0">
                  {summary.buckets.map((b) => (
                    <BucketCard key={String(b.key)} bucket={b} selected={account === b.key} showBalance={typeof b.balance === 'number' && isCurrent} onClick={() => setAccount(account === b.key ? null : b.key)} />
                  ))}
                </div>
              </Section>
            )}

            {summary.budgets.length > 0 && (
              <Section title="Presupuestos del mes" subtitle="Gasto por categoría frente a su límite">
                <Card className="grid gap-4 p-4 sm:grid-cols-2">
                  {summary.budgets.map((row) => {
                    const { color } = categoryStyle(row.category);
                    return (
                      <div key={row.category}>
                        <div className="mb-2 flex items-baseline justify-between gap-2 text-[13.5px]">
                          <span className="font-semibold">{row.category}</span>
                          <span className="text-fg-3">
                            <Money value={row.spent} tone={row.isOver ? 'neg' : 'default'} className="font-semibold" /> / <Money value={row.limit} tone="muted" />
                          </span>
                        </div>
                        <ProgressBar value={row.pct} color={row.isOver ? 'var(--neg)' : color} height={6} label={`${row.category}: ${Math.round(row.pct)}% del presupuesto`} />
                        {row.isOver && (
                          <p className="mt-1.5 text-[12px] font-semibold text-neg">
                            Te pasas en <Money value={row.spent - row.limit} tone="inherit" />
                          </p>
                        )}
                      </div>
                    );
                  })}
                </Card>
              </Section>
            )}

            {!isForecast && <ComparisonCard month={month} expenses={expenses} previous={previous} />}

            {/* Lista */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 px-1">
                <h2 className="text-[17px] font-semibold tracking-tight">
                  {isForecast ? `Gastos de ${monthName(month)}` : 'Movimientos'}
                </h2>
                <label className="relative inline-flex h-8 items-center gap-1.5 rounded-full bg-card-2 pr-3 pl-2.5 text-[12.5px] font-semibold text-fg-2">
                  <ArrowDownWideNarrow className="size-3.5" />
                  {sortLabels[sort]}
                  <select
                    aria-label="Ordenar por"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  >
                    {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                      <option key={k} value={k}>
                        {sortLabels[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {summary.categories.length > 1 && (
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar lg:mx-0 lg:flex-wrap lg:px-0">
                  <Chip selected={category === null} onClick={() => setCategory(null)}>
                    Todas
                  </Chip>
                  {summary.categories.map((c) => (
                    <Chip key={c} selected={category === c} onClick={() => setCategory(category === c ? null : c)} color={categoryStyle(c).color}>
                      {c}
                    </Chip>
                  ))}
                </div>
              )}

              {account !== null && (
                <div className="flex items-center gap-2 px-1 text-[13px] text-fg-2">
                  Cuenta: <strong className="text-fg">{account === 'none' ? 'Sin cuenta' : accountsById.get(account)?.name}</strong>
                  <button type="button" onClick={() => setAccount(null)} className="ml-auto inline-flex items-center gap-1 font-semibold text-accent-ink">
                    <X className="size-3.5" /> Quitar
                  </button>
                </div>
              )}

              {loading ? (
                <Card className="flex flex-col gap-3 p-4">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-12" />
                  ))}
                </Card>
              ) : filtered.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<ReceiptText />}
                    title={hasFilters ? 'Ningún gasto coincide' : `No hay gastos en ${monthName(month)}`}
                    description={hasFilters ? 'Prueba con otra búsqueda o quita los filtros.' : 'Pulsa + para añadir un gasto o escanear un ticket.'}
                    action={
                      hasFilters ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setCategory(null);
                            setAccount(null);
                            setSearch('');
                          }}
                        >
                          Quitar filtros
                        </Button>
                      ) : (
                        <Button icon={<Plus />} onClick={() => openExpenseForm({ month })}>
                          Añadir gasto
                        </Button>
                      )
                    }
                  />
                </Card>
              ) : (
                <div className="flex flex-col gap-4">
                  {pendingList.length > 0 && (
                    <ListGroupCard title="Pendientes" count={pendingList.length} total={pendingList.reduce((s, e) => s + e.amount, 0)} tone="warn">
                      {pendingList.map((e) => rowFor(e, false))}
                    </ListGroupCard>
                  )}
                  {paidList.length > 0 && (
                    <ListGroupCard title="Pagados" count={paidList.length} total={paidList.reduce((s, e) => s + e.amount, 0)} tone="pos">
                      {paidList.map((e) => rowFor(e, true))}
                    </ListGroupCard>
                  )}
                  <div className="flex items-center justify-between px-2 text-[14px]">
                    <span className="font-medium text-fg-2">{hasFilters ? 'Total filtrado' : 'Total del mes'}</span>
                    <Money value={filteredTotal} animated className="text-[17px] font-bold" />
                  </div>
                </div>
              )}
            </section>

            {!isForecast && <MovementsSection month={month} accounts={accounts} />}
          </motion.div>
        </AnimatePresence>
      )}

      <ExpenseDetailSheet
        expense={detailExpense}
        initialMode={detail?.mode ?? 'view'}
        month={month}
        accounts={accounts}
        onClose={() => setDetail(null)}
        onToggle={toggle}
        onChanged={replace}
      />
    </div>
  );
}

function ListGroupCard({ title, count, total, tone, children }: { title: string; count: number; total: number; tone: 'warn' | 'pos'; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="flex items-center gap-2 text-[12.5px] font-semibold tracking-wide text-fg-3 uppercase">
          <span className={cn('size-1.5 rounded-full', tone === 'warn' ? 'bg-warn' : 'bg-pos')} />
          {title} · {count}
        </span>
        <Money value={total} tone="muted" className="text-[13px] font-semibold" animated />
      </div>
      <div className="divide-y divide-line">
        <AnimatePresence initial={false}>
          {children}
        </AnimatePresence>
      </div>
    </Card>
  );
}

function MonthSummaryCard({
  loading,
  month,
  summary,
  count,
}: {
  loading: boolean;
  month: Date;
  summary: ReturnType<typeof useMonthExpenses>['summary'];
  count: number;
}) {
  const isCurrent = isSameMonth(month, new Date());
  if (loading) return <Skeleton className="h-[236px] rounded-[28px]" />;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-5 p-5">
        <Ring value={summary.paidPct} size={92} stroke={9} color="var(--pos)">
          <div className="text-center leading-none">
            <div className="tabular text-[19px] font-bold">{summary.paidPct}%</div>
            <div className="mt-1 text-[10.5px] font-semibold text-fg-3">pagado</div>
          </div>
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-fg-3">Total de {monthTitle(month).toLowerCase()}</div>
          <Money value={summary.total} animated splitDecimals className="block text-[32px] leading-tight font-bold tracking-[-0.035em]" />
          <div className="text-[12.5px] text-fg-3">
            {count} {count === 1 ? 'gasto' : 'gastos'}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-t border-line">
        <div className="border-r border-line p-4">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg-3">
            <span className="size-1.5 rounded-full bg-pos" /> Pagado
          </div>
          <Money value={summary.paid} animated tone="pos" className="mt-0.5 block text-[18px] font-bold" />
          <div className="text-[12px] text-fg-3">{summary.paidCount} pagos</div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg-3">
            <span className="size-1.5 rounded-full bg-warn" /> Pendiente
          </div>
          <Money value={summary.pending} animated tone={summary.pending > 0 ? 'warn' : 'muted'} className="mt-0.5 block text-[18px] font-bold" />
          <div className="text-[12px] text-fg-3">{summary.pendingCount} por pagar</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-line bg-line">
        <div className="bg-card-2/50 p-4">
          <div className="text-[12.5px] font-medium text-fg-3">Balance real</div>
          <Money value={summary.realBalance} animated tone={summary.realBalance < 0 ? 'neg' : 'default'} className="mt-0.5 block text-[18px] font-bold" />
          <div className="text-[11.5px] leading-snug text-fg-3">
            {isCurrent ? 'Saldo actual menos lo pendiente' : 'Saldo actual (los pendientes se descuentan en el mes en curso)'}
          </div>
        </div>
        <div className="bg-card-2/50 p-4">
          <div className="text-[12.5px] font-medium text-fg-3">Proyectado</div>
          <Money value={summary.projectedBalance} animated tone={summary.projectedBalance < 0 ? 'neg' : 'default'} className="mt-0.5 block text-[18px] font-bold" />
          <div className="text-[11.5px] leading-snug text-fg-3">{isCurrent ? 'Igual al real este mes' : 'Ingresos menos gastos del mes'}</div>
        </div>
      </div>
    </Card>
  );
}

function BucketCard({ bucket: b, selected, showBalance, onClick }: { bucket: AccountBucket; selected: boolean; showBalance: boolean; onClick: () => void }) {
  const paidShare = b.total > 0 ? (b.paid / b.total) * 100 : 0;
  const remaining = (b.balance ?? 0) - b.pending;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'card relative flex w-[176px] shrink-0 flex-col gap-2 p-4 text-left transition-shadow lg:w-auto',
        selected && 'ring-2 ring-fg'
      )}
    >
      <span className="flex items-center gap-2 text-[13px] font-semibold text-fg-2">
        <span className="size-2 rounded-full" style={{ background: b.color }} />
        <span className="truncate">{b.name}</span>
      </span>
      {showBalance ? (
        <>
          <Money value={b.balance!} animated tone={b.balance! < 0 ? 'neg' : 'default'} className="text-[19px] font-bold" />
          <div className="flex flex-col gap-1 text-[12px]">
            <span className="flex justify-between gap-2 text-fg-3">
              Pendiente <Money value={b.pending > 0 ? -b.pending : 0} tone={b.pending > 0 ? 'warn' : 'muted'} className="font-semibold" />
            </span>
            <span className="flex justify-between gap-2 border-t border-line pt-1 font-semibold text-fg-2">
              Te quedará <Money value={remaining} tone={remaining < 0 ? 'neg' : 'pos'} className="font-bold" />
            </span>
          </div>
        </>
      ) : (
        <>
          <Money value={b.total} animated className="text-[19px] font-bold" />
          <ProgressBar value={paidShare} color="var(--pos)" height={4} label={`Pagado ${Math.round(paidShare)}%`} />
          <div className="flex flex-col gap-1 text-[12px] text-fg-3">
            <span className="flex justify-between gap-2">
              Pagado <Money value={b.paid} tone="pos" className="font-semibold" />
            </span>
            <span className="flex justify-between gap-2">
              Pendiente <Money value={b.pending} tone={b.pending > 0 ? 'warn' : 'muted'} className="font-semibold" />
            </span>
          </div>
        </>
      )}
    </motion.button>
  );
}
