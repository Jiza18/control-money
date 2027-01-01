import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { addMonths, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, Eye, EyeOff, Flag, History, MoreHorizontal, Pencil, Percent, PiggyBank, Plus, ReceiptText, Search, Trash2, TrendingUp, X } from 'lucide-react';
import type { SavingsGoal, SavingsMovement } from '../../db/config';
import { deleteSavingsGoal } from '../../db';
import { FREQUENCY_LABELS, getInterestStatus, hasInterest, monthsToTarget } from '../../db/savingsInterest';
import { endExpenseForGoal, getMovementsByGoal } from '../../db/savingsMovementsService';
import { longDate } from '../../lib/dates';
import { notifyExpensesChanged } from '../../lib/events';
import { usePrivacy } from '../../contexts/PrivacyContext';
import { useToast } from '../../contexts/ToastContext';
import { Badge, Button, Card, ConfirmSheet, EmptyState, IconButton, Money, PageHeader, ProgressBar, Ring, Segmented, Skeleton } from '../../ui';
import { useActions } from '../shell/ActionsContext';
import { useSavings } from './useSavings';
import { HistorySheet, MovementSheet } from './MovementSheets';
import { formatMonths, formatRate } from './format';
import { cn } from '../../lib/cn';

type StatusFilter = 'all' | 'in_progress' | 'completed';

interface MovementState {
  open: boolean;
  goal: SavingsGoal | null;
  type?: SavingsMovement['type'];
  amount?: number;
  date?: Date;
}

const GOAL_COLORS = ['#22C55E', '#3B82F6', '#A855F7', '#F97316', '#06B6D4', '#EC4899'];

export default function SavingsPage() {
  const toast = useToast();
  const { openGoalForm } = useActions();
  const { privacyMode, togglePrivacy } = usePrivacy();
  const { goals, setGoals, movementsByGoal, setMovementsByGoal, loading, reload } = useSavings();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [movement, setMovement] = useState<MovementState>({ open: false, goal: null });
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const historyGoal = historyId != null ? goals.find((g) => g.id === historyId) ?? null : null;

  const filtered = goals.filter((g) => {
    const q = search.toLowerCase();
    const matchesSearch = g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
    const matchesStatus = status === 'all' || (status === 'completed' && g.completed) || (status === 'in_progress' && !g.completed);
    return matchesSearch && matchesStatus;
  });

  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalCurrent = goals.reduce((s, g) => s + g.currentAmount, 0);
  const totalProgress = totalTarget > 0 ? Math.round((totalCurrent / totalTarget) * 100) : 0;
  const totalMonthly = goals.reduce((s, g) => s + g.monthlyContribution, 0);
  const completedCount = goals.filter((g) => g.completed).length;

  // Resumen de las metas visibles
  const visTarget = filtered.reduce((s, g) => s + g.targetAmount, 0);
  const visCurrent = filtered.reduce((s, g) => s + g.currentAmount, 0);
  const visMonthly = filtered.reduce((s, g) => s + g.monthlyContribution, 0);
  const visRemaining = filtered.reduce((s, g) => s + Math.max(g.targetAmount - g.currentAmount, 0), 0);

  // Tras un movimiento la meta cambia de saldo: refrescar meta y movimientos
  const handleGoalChanged = async (updated: SavingsGoal) => {
    setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setMovementsByGoal(await getMovementsByGoal());
    notifyExpensesChanged();
  };

  const handleDelete = async () => {
    if (deleteId === null) return;
    try {
      await endExpenseForGoal(deleteId);
      await deleteSavingsGoal(deleteId);
      await reload();
      notifyExpensesChanged();
      toast.success('Meta eliminada');
    } catch (error) {
      console.error('Error eliminando objetivo de ahorro', error);
      toast.error('No se pudo eliminar la meta');
    }
    setDeleteId(null);
  };

  return (
    <div>
      <PageHeader
        title="Ahorros"
        eyebrow={goals.length > 0 ? `${goals.length} ${goals.length === 1 ? 'meta' : 'metas'} · ${completedCount} ${completedCount === 1 ? 'completada' : 'completadas'}` : undefined}
        actions={
          <>
            <IconButton label={privacyMode ? 'Mostrar importes' : 'Ocultar importes'} variant="soft" onClick={togglePrivacy}>
              {privacyMode ? <EyeOff /> : <Eye />}
            </IconButton>
            <Button icon={<Plus />} onClick={() => openGoalForm()} className="hidden sm:inline-flex">
              Nueva meta
            </Button>
            <IconButton label="Nueva meta" variant="solid" onClick={() => openGoalForm()} className="sm:hidden">
              <Plus />
            </IconButton>
          </>
        }
      />

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-52 rounded-[30px]" />
          <Skeleton className="h-72 rounded-[24px]" />
        </div>
      ) : goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PiggyBank />}
            title="No tienes metas de ahorro"
            description="Crea tu primera meta: un viaje, un colchón de seguridad o la entrada de un piso."
            action={
              <Button icon={<Plus />} onClick={() => openGoalForm()}>
                Nueva meta
              </Button>
            }
          />
        </Card>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-6">
          {/* Hero */}
          <div className="relative overflow-hidden rounded-[30px] bg-hero p-5 text-hero-fg shadow-float ring-1 ring-white/[0.06] sm:p-6">
            <div aria-hidden className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-[#22C55E] opacity-[0.18] blur-3xl" />
            <div className="relative flex items-center gap-5">
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium text-white/60">Total ahorrado</div>
                <Money value={totalCurrent} animated splitDecimals tone="inherit" className="mt-1.5 block text-[42px] leading-none font-bold tracking-[-0.045em] sm:text-[50px]" />
                <div className="mt-2 text-[13px] text-white/55">
                  de <Money value={totalTarget} tone="inherit" className="text-white/80" /> en total
                </div>
              </div>
              <Ring value={totalProgress} size={96} stroke={9} color="#4ADE80" track="rgb(255 255 255 / 0.1)">
                <div className="text-center leading-none">
                  <div className="tabular text-[20px] font-bold text-white">{totalProgress}%</div>
                  <div className="mt-1 text-[10.5px] font-semibold text-white/50">global</div>
                </div>
              </Ring>
            </div>
            <div className="relative mt-5 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/[0.06] p-3">
                <div className="text-[12px] font-medium text-white/50">Aporte mensual</div>
                <Money value={totalMonthly} tone="inherit" className="mt-0.5 block text-[16px] font-semibold" />
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-3">
                <div className="text-[12px] font-medium text-white/50">Te falta</div>
                <Money value={Math.max(totalTarget - totalCurrent, 0)} tone="inherit" className="mt-0.5 block text-[16px] font-semibold" />
              </div>
            </div>
          </div>

          {/* Filtros */}
          <div className="flex items-center gap-2">
            <Segmented
              ariaLabel="Filtrar por estado"
              value={status}
              onChange={setStatus}
              className="flex-1 sm:max-w-sm"
              options={[
                { value: 'all', label: 'Todas' },
                { value: 'in_progress', label: 'En curso' },
                { value: 'completed', label: 'Completadas' },
              ]}
            />
            <IconButton
              label={searchOpen ? 'Cerrar búsqueda' : 'Buscar metas'}
              variant="soft"
              size="lg"
              className="size-11 rounded-2xl"
              onClick={() => {
                setSearchOpen((o) => !o);
                if (searchOpen) setSearch('');
              }}
            >
              {searchOpen ? <X /> : <Search />}
            </IconButton>
          </div>
          <AnimatePresence initial={false}>
            {searchOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="-mt-3 overflow-hidden">
                <input
                  autoFocus
                  type="search"
                  placeholder="Buscar por nombre o descripción"
                  aria-label="Buscar metas"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-12 w-full rounded-2xl border border-line bg-card px-4 text-[16px] outline-none placeholder:text-fg-3 focus:ring-4 focus:ring-accent-soft"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState icon={<Search />} title="Ninguna meta coincide" description="Prueba con otra búsqueda o cambia el filtro de estado." />
            </Card>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <AnimatePresence initial={false}>
                  {filtered.map((goal, i) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      index={i}
                      color={GOAL_COLORS[(goal.id ?? i) % GOAL_COLORS.length]}
                      movements={(goal.id && movementsByGoal[goal.id]) || []}
                      menuOpen={menuId === goal.id}
                      onMenu={() => setMenuId(menuId === goal.id ? null : goal.id!)}
                      onDeposit={() => setMovement({ open: true, goal })}
                      onRegisterInterest={(amount, date) => setMovement({ open: true, goal, type: 'interest', amount, date })}
                      onHistory={() => {
                        setMenuId(null);
                        setHistoryId(goal.id!);
                      }}
                      onEdit={() => {
                        setMenuId(null);
                        openGoalForm(goal);
                      }}
                      onDelete={() => {
                        setMenuId(null);
                        setDeleteId(goal.id!);
                      }}
                    />
                  ))}
                </AnimatePresence>
              </div>

              <Card className="p-5">
                <div className="mb-4 flex items-baseline justify-between">
                  <h2 className="text-[16px] font-semibold">Totales</h2>
                  <span className="text-[12.5px] text-fg-3">
                    {filtered.length} {filtered.length === 1 ? 'meta' : 'metas'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    { label: 'Objetivo', value: visTarget },
                    { label: 'Ahorrado', value: visCurrent },
                    { label: 'Aporte mensual', value: visMonthly },
                    { label: 'Restante', value: visRemaining },
                  ].map((s) => (
                    <div key={s.label}>
                      <div className="text-[12px] font-medium text-fg-3">{s.label}</div>
                      <Money value={s.value} className="mt-0.5 block text-[16px] font-bold" />
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <ProgressBar value={visTarget > 0 ? (visCurrent / visTarget) * 100 : 0} color="#22C55E" height={6} />
                  <span className="tabular text-[12.5px] font-bold">{visTarget > 0 ? Math.round((visCurrent / visTarget) * 100) : 0}%</span>
                </div>
              </Card>
            </>
          )}
        </motion.div>
      )}

      <MovementSheet
        open={movement.open}
        goal={movement.goal}
        initialType={movement.type}
        initialAmount={movement.amount}
        initialDate={movement.date}
        onClose={() => setMovement((m) => ({ ...m, open: false }))}
        onSaved={handleGoalChanged}
      />
      <HistorySheet
        open={historyGoal !== null}
        goal={historyGoal}
        onClose={() => setHistoryId(null)}
        onNewMovement={() => {
          const g = historyGoal;
          setHistoryId(null);
          if (g) setTimeout(() => setMovement({ open: true, goal: g }), 250);
        }}
        onChanged={handleGoalChanged}
      />
      <ConfirmSheet
        open={deleteId !== null}
        title="¿Eliminar esta meta?"
        description="Se borrarán también sus movimientos. Si su aporte estaba en Gastos, se conservan los meses ya pagados."
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

interface GoalCardProps {
  goal: SavingsGoal;
  index: number;
  color: string;
  movements: SavingsMovement[];
  menuOpen: boolean;
  onMenu: () => void;
  onDeposit: () => void;
  onRegisterInterest: (amount: number, date: Date) => void;
  onHistory: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function GoalCard({ goal, index, color, movements, menuOpen, onMenu, onDeposit, onRegisterInterest, onHistory, onEdit, onDelete }: GoalCardProps) {
  const percent = goal.targetAmount > 0 ? Math.min(Math.round((goal.currentAmount / goal.targetAmount) * 100), 100) : 0;
  const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
  const interestStatus = getInterestStatus(goal, movements);
  // Proyección desde hoy con el aporte mensual y, si los hay, los intereses
  const months = monthsToTarget(goal.currentAmount, goal.targetAmount, goal.monthlyContribution, goal);
  const timeRemaining = months === 0 ? 'Objetivo alcanzado' : months === null ? 'Sin aportes previstos' : formatMonths(months);
  const estimated = months === null ? '—' : months === 0 ? 'Ya alcanzada' : format(addMonths(new Date(), months), 'MMM yyyy', { locale: es });
  const accent = goal.completed ? 'var(--pos)' : color;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ delay: index * 0.05, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="card relative flex flex-col gap-4 p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: accent }}>
          {goal.completed ? <Check className="size-5" strokeWidth={2.8} /> : <Flag className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16.5px] font-semibold tracking-tight">{goal.name}</h3>
          <p className={cn('truncate text-[13px]', goal.description ? 'text-fg-3' : 'text-fg-3/70')}>{goal.description || 'Sin descripción'}</p>
        </div>
        <div className="relative">
          <IconButton label="Más opciones" size="sm" onClick={onMenu}>
            <MoreHorizontal />
          </IconButton>
          <AnimatePresence>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={onMenu} aria-hidden />
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.14 }}
                  className="absolute top-9 right-0 z-20 w-48 origin-top-right overflow-hidden rounded-2xl border border-line bg-card p-1 shadow-float"
                  role="menu"
                >
                  {[
                    { icon: History, label: 'Movimientos', onClick: onHistory },
                    { icon: Pencil, label: 'Editar meta', onClick: onEdit },
                    { icon: Trash2, label: 'Eliminar', onClick: onDelete, danger: true },
                  ].map((it) => (
                    <button
                      key={it.label}
                      type="button"
                      role="menuitem"
                      onClick={it.onClick}
                      className={cn('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium hover:bg-card-2', it.danger && 'text-neg')}
                    >
                      <it.icon className="size-4" />
                      {it.label}
                    </button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      {(hasInterest(goal) || (goal.addToExpenses && goal.monthlyContribution > 0 && !goal.completed) || goal.completed) && (
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {goal.completed && <Badge tone="pos">Completada</Badge>}
          {hasInterest(goal) && (
            <Badge tone="info" icon={<Percent />}>
              {formatRate(goal.interestRate!)} · {FREQUENCY_LABELS[goal.interestFrequency ?? 'annual']}
            </Badge>
          )}
          {hasInterest(goal) && (goal.interestTaxRate ?? 0) > 0 && <Badge>Retención {formatRate(goal.interestTaxRate!)}</Badge>}
          {goal.addToExpenses && goal.monthlyContribution > 0 && !goal.completed && <Badge icon={<ReceiptText />}>En Gastos cada mes</Badge>}
        </div>
      )}

      <div>
        <div className="mb-2 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <Money value={goal.currentAmount} animated className="text-[26px] leading-none font-bold tracking-[-0.03em]" />
            <span className="ml-1.5 text-[13px] text-fg-3">
              de <Money value={goal.targetAmount} tone="muted" />
            </span>
          </div>
          <span className="tabular text-[15px] font-bold" style={{ color: accent }}>
            {percent}%
          </span>
        </div>
        <ProgressBar value={percent} color={accent} height={8} label={`${goal.name}: ${percent}%`} />
      </div>

      {interestStatus && (
        <div className={cn('flex items-center gap-3 rounded-[18px] p-3', interestStatus.isDue ? 'bg-warn-soft' : 'bg-pos-soft')}>
          <TrendingUp className={cn('size-5 shrink-0', interestStatus.isDue ? 'text-warn' : 'text-pos')} />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] leading-snug font-semibold">
              {interestStatus.isDue ? 'Intereses pendientes de registrar' : 'Intereses estimados'}{' '}
              <span className={interestStatus.isDue ? 'text-warn' : 'text-pos'}>
                +<Money value={interestStatus.accrued} tone="inherit" />
              </span>
            </div>
            <div className="text-[12px] leading-snug text-fg-3">
              {interestStatus.isDue
                ? `Periodo cerrado el ${longDate(interestStatus.periodEnd)}`
                : `Desde el ${longDate(interestStatus.periodStart)} · se abonan el ${longDate(interestStatus.periodEnd)}`}
            </div>
          </div>
          {interestStatus.isDue && (
            <Button size="sm" variant="inverse" onClick={() => onRegisterInterest(interestStatus.accrued, interestStatus.periodEnd)}>
              Registrar
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-[18px] bg-card-2/60 p-3.5">
        <div>
          <div className="text-[11.5px] font-medium text-fg-3">Aporte mensual</div>
          <div className="text-[14px] font-semibold">
            <Money value={goal.monthlyContribution} />
            <span className="text-[12px] font-normal text-fg-3"> /mes</span>
          </div>
        </div>
        <div>
          <div className="text-[11.5px] font-medium text-fg-3">Restante</div>
          <Money value={remaining} className="text-[14px] font-semibold" />
        </div>
        <div>
          <div className="text-[11.5px] font-medium text-fg-3">Fecha estimada</div>
          <div className="text-[14px] font-semibold capitalize">{estimated}</div>
        </div>
        <div>
          <div className="text-[11.5px] font-medium text-fg-3">Tiempo restante</div>
          <div className="text-[14px] font-semibold">{timeRemaining}</div>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-[1fr_auto] gap-2">
        <Button icon={<Plus />} onClick={onDeposit}>
          Aportar
        </Button>
        <Button variant="secondary" icon={<History />} onClick={onHistory}>
          Historial
        </Button>
      </div>
    </motion.article>
  );
}
