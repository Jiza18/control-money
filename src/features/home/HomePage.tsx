import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronRight, Eye, EyeOff, PartyPopper, PiggyBank, Plus, Wallet } from 'lucide-react';
import { hasAccountBalances, hasBalance } from '../../db/accountBalances';
import { useMonthExpenses } from '../expenses/useMonthExpenses';
import { isPaidIn } from '../expenses/monthMath';
import ExpenseRow from '../expenses/ExpenseRow';
import ExpenseDetailSheet from '../expenses/ExpenseDetailSheet';
import { useSavings } from '../savings/useSavings';
import { useActions } from '../shell/ActionsContext';
import { usePrivacy } from '../../contexts/PrivacyContext';
import { greeting, monthName, todayLabel } from '../../lib/dates';
import { categoryStyle, tint } from '../../lib/categories';
import { Button, Card, EmptyState, IconButton, Money, PageHeader, ProgressBar, Ring, Section, Skeleton } from '../../ui';
import PayrollCard from './PayrollCard';
import BalanceSheet from './BalanceSheet';
import { cn } from '../../lib/cn';
import { dailyAllowance, upcomingPayments } from '../insights/insights';
import ComparisonCard from '../insights/ComparisonCard';
import { usePreviousMonthExpenses } from '../insights/usePreviousMonth';
import ReconcileSheet from '../movements/ReconcileSheet';

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const } },
};

export default function HomePage() {
  const navigate = useNavigate();
  const [month] = useState(() => new Date());
  const { expenses, balance, accounts, loading, summary, toggle, replace } = useMonthExpenses(month);
  const { goals } = useSavings();
  const { openExpenseForm, openGoalForm } = useActions();
  const { privacyMode, togglePrivacy } = usePrivacy();
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const previous = usePreviousMonthExpenses(month);
  const [detailId, setDetailId] = useState<number | null>(null);
  const detail = detailId != null ? expenses.find((e) => e.id === detailId) ?? null : null;

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const pending = useMemo(
    () =>
      expenses
        .filter((e) => !isPaidIn(e, month))
        .sort((a, b) => new Date(a.date).getDate() - new Date(b.date).getDate() || b.amount - a.amount),
    [expenses, month]
  );
  const groups = useMemo(() => {
    const { overdue, soon } = upcomingPayments(expenses, month);
    const shown = new Set([...overdue, ...soon].map((p) => p.expense));
    return [
      { key: 'overdue', title: 'Atrasados', items: overdue.map((p) => p.expense) },
      { key: 'soon', title: 'Próximos 7 días', items: soon.map((p) => p.expense) },
      { key: 'later', title: 'Más adelante', items: pending.filter((e) => !shown.has(e)) },
    ].filter((g) => g.items.length > 0);
  }, [expenses, month, pending]);
  const weekTotal = groups.find((g) => g.key === 'soon')?.items.reduce((s, e) => s + e.amount, 0) ?? 0;
  const allowance = useMemo(() => dailyAllowance(expenses, summary.realBalance, new Date()), [expenses, summary.realBalance]);
  const byAccount = hasAccountBalances(accounts);
  const tracked = accounts.filter(hasBalance);
  const noBalance = !balance || (balance.amount === 0 && !byAccount);

  const savingsTotal = goals.reduce((s, g) => s + g.currentAmount, 0);
  const savingsTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const savingsPct = savingsTarget > 0 ? (savingsTotal / savingsTarget) * 100 : 0;
  const topGoals = [...goals].filter((g) => !g.completed).slice(0, 3);

  const privacyButton = (
    <IconButton label={privacyMode ? 'Mostrar importes' : 'Ocultar importes'} onClick={togglePrivacy} variant="soft">
      {privacyMode ? <EyeOff /> : <Eye />}
    </IconButton>
  );

  return (
    <div>
      <PageHeader title={greeting()} eyebrow={todayLabel()} actions={privacyButton} />

      <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Hero: lo que te queda este mes */}
          <motion.div variants={item}>
            <div className="relative overflow-hidden rounded-[30px] bg-hero p-5 text-hero-fg shadow-float ring-1 ring-white/[0.06] sm:p-6">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -top-24 -right-16 size-72 rounded-full bg-[#C8F169] opacity-[0.16] blur-3xl" />
                <div className="absolute -bottom-28 -left-20 size-64 rounded-full bg-[#6EE7F9] opacity-[0.08] blur-3xl" />
                <div
                  className="absolute inset-0 opacity-[0.35]"
                  style={{
                    backgroundImage: 'radial-gradient(rgb(255 255 255 / 0.07) 1px, transparent 1px)',
                    backgroundSize: '14px 14px',
                    maskImage: 'linear-gradient(to bottom, black, transparent 70%)',
                  }}
                />
              </div>

              <div className="relative">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] font-medium text-white/60">Te quedará en {monthName(month)}</span>
                  <button
                    type="button"
                    onClick={() => setBalanceOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-3 text-[12.5px] font-semibold text-white/85 transition hover:bg-white/15 active:scale-95"
                  >
                    <Wallet className="size-3.5" />
                    Saldo
                  </button>
                </div>

                {loading ? (
                  <div className="mt-3 h-[52px] w-56 animate-pulse rounded-2xl bg-white/10" />
                ) : (
                  <Money
                    value={summary.realBalance}
                    animated
                    splitDecimals
                    tone="inherit"
                    className={cn('mt-2 block text-[48px] leading-none font-bold tracking-[-0.045em] sm:text-[56px]', summary.realBalance < 0 && 'text-[#FCA5A5]')}
                  />
                )}

                {noBalance && !loading ? (
                  <button
                    type="button"
                    onClick={() => setBalanceOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-[13px] font-semibold text-accent-fg"
                  >
                    <Plus className="size-4" /> Pon tu saldo para empezar
                  </button>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button type="button" onClick={() => setBalanceOpen(true)} className="rounded-2xl bg-white/[0.06] p-3 text-left transition hover:bg-white/10">
                      <div className="text-[12px] font-medium text-white/50">Saldo actual</div>
                      <Money value={balance?.amount ?? 0} tone="inherit" animated className="mt-0.5 block text-[17px] font-semibold" />
                    </button>
                    <button type="button" onClick={() => navigate('/expenses')} className="rounded-2xl bg-white/[0.06] p-3 text-left transition hover:bg-white/10">
                      <div className="text-[12px] font-medium text-white/50">Por pagar</div>
                      <Money value={summary.pending} tone="inherit" animated className="mt-0.5 block text-[17px] font-semibold text-[#FCD34D]" />
                    </button>
                  </div>
                )}

                {!noBalance && !loading && (
                  <div className="mt-3 rounded-2xl bg-white/[0.06] p-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[12px] font-medium text-white/50">{allowance.leftToday >= 0 ? 'Hoy puedes gastar' : 'Hoy te has pasado'}</span>
                      <span className="text-[11.5px] text-white/45">
                        <Money value={allowance.perDay} tone="inherit" className="text-white/75" />
                        /día · {allowance.daysLeft} {allowance.daysLeft === 1 ? 'día' : 'días'}
                      </span>
                    </div>
                    <Money
                      value={Math.abs(allowance.leftToday)}
                      tone="inherit"
                      animated
                      className={cn('mt-0.5 block text-[22px] font-bold tracking-tight', allowance.leftToday < 0 ? 'text-[#FCA5A5]' : 'text-[#C8F169]')}
                    />
                    {allowance.perDay > 0 && (
                      <ProgressBar
                        value={Math.min((allowance.spentToday / allowance.perDay) * 100, 100)}
                        color={allowance.leftToday < 0 ? '#FCA5A5' : '#C8F169'}
                        track="rgb(255 255 255 / 0.1)"
                        height={4}
                        className="mt-2"
                        label={`Gastado hoy ${Math.round((allowance.spentToday / allowance.perDay) * 100)}% de lo diario`}
                      />
                    )}
                    <div className="mt-1.5 text-[11.5px] text-white/45">
                      {allowance.perDay === 0 ? (
                        'No te queda margen hasta fin de mes'
                      ) : (
                        <>
                          Gastado hoy <Money value={allowance.spentToday} tone="inherit" className="text-white/75" /> · este mes en el día a día{' '}
                          <Money value={allowance.spentThisMonth} tone="inherit" className="text-white/75" />
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-white/55">
                    <span>
                      Pagado <Money value={summary.paid} tone="inherit" className="text-white/85" /> de{' '}
                      <Money value={summary.total} tone="inherit" className="text-white/85" />
                    </span>
                    <span className="tabular text-white/85">{summary.paidPct}%</span>
                  </div>
                  <ProgressBar value={summary.paidPct} color="#C8F169" track="rgb(255 255 255 / 0.1)" height={6} label="Pagado este mes" />
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div variants={item}>
            <PayrollCard month={month} />
          </motion.div>

          {/* Cuentas */}
          {accounts.length > 0 && (
            <motion.div variants={item}>
              <Section
                title="Tus cuentas"
                action={
                  <span className="flex items-center gap-3">
                    {tracked.length > 0 && (
                      <button type="button" onClick={() => setReconcileOpen(true)} className="text-[13.5px] font-semibold text-accent-ink">
                        Cuadrar
                      </button>
                    )}
                    <button type="button" onClick={() => setBalanceOpen(true)} className="text-[13.5px] font-semibold text-accent-ink">
                      Editar saldos
                    </button>
                  </span>
                }
              >
                <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 no-scrollbar lg:mx-0 lg:grid lg:grid-cols-2 lg:px-0">
                  {(tracked.length > 0 ? tracked : accounts).map((a, i) => {
                    const bucket = summary.buckets.find((b) => b.key === a.id);
                    const remaining = (a.balance ?? 0) - (bucket?.pending ?? 0);
                    return (
                      <motion.button
                        key={a.id}
                        type="button"
                        onClick={() => navigate('/expenses', { state: { account: a.id } })}
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.05 * i, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        whileTap={{ scale: 0.97 }}
                        className="card relative w-[168px] shrink-0 snap-start overflow-hidden p-4 text-left lg:w-auto"
                      >
                        <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: a.color }} />
                        <span
                          aria-hidden
                          className="pointer-events-none absolute -top-10 -right-8 size-24 rounded-full blur-2xl"
                          style={{ background: tint(a.color, 0.22) }}
                        />
                        <span className="relative flex items-center gap-2 text-[13px] font-semibold text-fg-2">
                          <span className="size-2 rounded-full" style={{ background: a.color }} />
                          <span className="truncate">{a.name}</span>
                        </span>
                        {typeof a.balance === 'number' ? (
                          <>
                            <Money value={a.balance} animated className="relative mt-2 block text-[21px] font-bold" tone={a.balance < 0 ? 'neg' : 'default'} />
                            <span className="relative mt-2 flex items-center justify-between gap-1 text-[12px] text-fg-3">
                              <span>Te quedará</span>
                              <Money value={remaining} tone={remaining < 0 ? 'neg' : 'pos'} className="font-semibold" />
                            </span>
                          </>
                        ) : (
                          <span className="relative mt-2 block text-[13px] text-fg-3">Sin saldo</span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </Section>
            </motion.div>
          )}

          {/* Por pagar */}
          <motion.div variants={item}>
            <Section
              title="Por pagar este mes"
              subtitle={
                pending.length > 0 ? (
                  weekTotal > 0 ? (
                    <>
                      Esta semana <Money value={weekTotal} tone="inherit" className="font-semibold text-fg-2" /> · {pending.length} en total
                    </>
                  ) : (
                    `${pending.length} ${pending.length === 1 ? 'pago pendiente' : 'pagos pendientes'}`
                  )
                ) : undefined
              }
              action={
                <button type="button" onClick={() => navigate('/expenses')} className="inline-flex items-center gap-0.5 text-[13.5px] font-semibold text-accent-ink">
                  Ver todo <ChevronRight className="size-4" />
                </button>
              }
            >
              <Card className="overflow-hidden">
                {loading ? (
                  <div className="flex flex-col gap-3 p-4">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-12" />
                    ))}
                  </div>
                ) : expenses.length === 0 ? (
                  <EmptyState
                    icon={<Plus />}
                    title="Aún no hay gastos este mes"
                    description="Añade tus gastos fijos una vez y se repetirán solos cada mes."
                    action={<Button onClick={() => openExpenseForm({ month })} icon={<Plus />}>Añadir gasto</Button>}
                  />
                ) : pending.length === 0 ? (
                  <EmptyState icon={<PartyPopper />} title="¡Todo pagado!" description={`No te queda nada pendiente en ${monthName(month)}.`} />
                ) : (
                  <div>
                    {(() => {
                      // Como mucho 6 filas, repartidas por grupos en orden
                      let left = 6;
                      return groups.map((g) => {
                        const rows = g.items.slice(0, Math.max(left, 0));
                        left -= rows.length;
                        if (rows.length === 0) return null;
                        return (
                          <div key={g.key}>
                            {groups.length > 1 && (
                              <div
                                className={cn(
                                  'border-b border-line px-4 pt-3 pb-1.5 text-[11.5px] font-semibold tracking-wide uppercase',
                                  g.key === 'overdue' ? 'text-neg' : 'text-fg-3'
                                )}
                              >
                                {g.title}
                              </div>
                            )}
                            <div className="divide-y divide-line border-b border-line last:border-b-0">
                              <AnimatePresence initial={false}>
                                {rows.map((e) => (
                                  <ExpenseRow
                                    key={e.id}
                                    expense={e}
                                    paid={false}
                                    account={e.accountId != null ? accountsById.get(e.accountId) : undefined}
                                    onToggle={() => toggle(e)}
                                    onOpen={() => setDetailId(e.id ?? null)}
                                  />
                                ))}
                              </AnimatePresence>
                            </div>
                          </div>
                        );
                      });
                    })()}
                    {pending.length > 6 && (
                      <button
                        type="button"
                        onClick={() => navigate('/expenses')}
                        className="flex w-full items-center justify-center gap-1 py-3 text-[13.5px] font-semibold text-fg-2 hover:bg-card-2"
                      >
                        Ver {pending.length - 6} más <ChevronRight className="size-4" />
                      </button>
                    )}
                  </div>
                )}
              </Card>
            </Section>
          </motion.div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {previous && previous.length > 0 && expenses.length > 0 && (
            <motion.div variants={item}>
              <ComparisonCard month={month} expenses={expenses} previous={previous} limit={3} />
            </motion.div>
          )}

          {/* Presupuestos */}
          {summary.budgets.length > 0 && (
            <motion.div variants={item}>
              <Section title="Presupuestos">
                <Card className="flex flex-col gap-4 p-4">
                  {summary.budgets.map((b) => {
                    const { color } = categoryStyle(b.category);
                    return (
                      <div key={b.category}>
                        <div className="mb-2 flex items-baseline justify-between gap-2 text-[13.5px]">
                          <span className="font-semibold">{b.category}</span>
                          <span className="text-fg-3">
                            <Money value={b.spent} tone={b.isOver ? 'neg' : 'default'} className="font-semibold" /> / <Money value={b.limit} tone="muted" />
                          </span>
                        </div>
                        <ProgressBar value={b.pct} color={b.isOver ? 'var(--neg)' : color} height={6} label={`${b.category}: ${Math.round(b.pct)}%`} />
                      </div>
                    );
                  })}
                </Card>
              </Section>
            </motion.div>
          )}

          {/* Ahorros */}
          <motion.div variants={item}>
            <Section
              title="Ahorros"
              action={
                <button type="button" onClick={() => navigate('/savings')} className="inline-flex items-center gap-0.5 text-[13.5px] font-semibold text-accent-ink">
                  Ver metas <ChevronRight className="size-4" />
                </button>
              }
            >
              <Card className="p-4">
                {goals.length === 0 ? (
                  <EmptyState
                    className="py-6"
                    icon={<PiggyBank />}
                    title="Sin metas todavía"
                    description="Crea una meta y sigue cuánto te falta."
                    action={<Button variant="secondary" onClick={() => openGoalForm()} icon={<Plus />}>Crear meta</Button>}
                  />
                ) : (
                  <>
                    <div className="flex items-center gap-4">
                      <Ring value={savingsPct} size={68} stroke={7} color="#22C55E">
                        <span className="tabular text-[13px] font-bold">{Math.round(savingsPct)}%</span>
                      </Ring>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg-3">Total ahorrado</div>
                        <Money value={savingsTotal} animated splitDecimals className="block text-[26px] font-bold" />
                        <div className="text-[12.5px] text-fg-3">
                          de <Money value={savingsTarget} tone="muted" />
                        </div>
                      </div>
                    </div>
                    {topGoals.length > 0 && (
                      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
                        {topGoals.map((g) => {
                          const pct = g.targetAmount > 0 ? (g.currentAmount / g.targetAmount) * 100 : 0;
                          return (
                            <button key={g.id} type="button" onClick={() => navigate('/savings')} className="text-left">
                              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13.5px]">
                                <span className="truncate font-semibold">{g.name}</span>
                                <span className="tabular shrink-0 text-fg-3">{Math.round(Math.min(pct, 100))}%</span>
                              </div>
                              <ProgressBar value={pct} color="#22C55E" height={5} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </Card>
            </Section>
          </motion.div>

          <motion.div variants={item}>
            <button
              type="button"
              onClick={() => navigate('/expenses', { state: { monthOffset: 1 } })}
              className="card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-card-2"
            >
              <span>
                <span className="block text-[15px] font-semibold">Planifica el mes que viene</span>
                <span className="text-[13px] text-fg-3">Nómina, reparto y lo que te quedará</span>
              </span>
              <ArrowUpRight className="size-5 text-fg-3" />
            </button>
          </motion.div>
        </div>
      </motion.div>

      <BalanceSheet open={balanceOpen} onClose={() => setBalanceOpen(false)} />
      <ReconcileSheet open={reconcileOpen} onClose={() => setReconcileOpen(false)} />
      <ExpenseDetailSheet expense={detail} month={month} accounts={accounts} onClose={() => setDetailId(null)} onToggle={toggle} onChanged={replace} />
    </div>
  );
}
