import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, History, Percent, Plus, Undo2 } from 'lucide-react';
import type { Account, Expense, SavingsGoal, SavingsMovement } from '../../db/config';
import { getAllAccounts } from '../../db/accountsService';
import { hasBalance } from '../../db/accountBalances';
import { getCurrentBalance } from '../../db';
import { addSavingsMovement, deleteSavingsMovement, findGoalExpense, getSavingsMovements, isExpenseMonthPending } from '../../db/savingsMovementsService';
import { hasInterest } from '../../db/savingsInterest';
import { formatCurrency } from '../../utils/formatters';
import { longDate, monthName } from '../../lib/dates';
import { AmountInput, Button, Checkbox, Chip, DateInput, Dot, EmptyState, Field, Money, Segmented, Sheet, Skeleton, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

type MovementType = SavingsMovement['type'];

const movementLabels: Record<MovementType, string> = { deposit: 'Aportación', withdrawal: 'Retirada', interest: 'Intereses' };
const toggleLabels: Record<MovementType, string> = { deposit: 'Aportar', withdrawal: 'Retirar', interest: 'Intereses' };
const savedMessages: Record<MovementType, string> = {
  deposit: 'Aportación registrada',
  withdrawal: 'Retirada registrada',
  interest: 'Intereses registrados',
};

export function MovementIcon({ type, size = 40 }: { type: MovementType; size?: number }) {
  const styles = {
    deposit: 'bg-accent-soft text-accent-ink',
    withdrawal: 'bg-neg-soft text-neg',
    interest: 'bg-pos-soft text-pos',
  };
  const Icon = type === 'withdrawal' ? ArrowUpRight : type === 'interest' ? Percent : ArrowDownLeft;
  return (
    <span className={cn('flex shrink-0 items-center justify-center rounded-[13px]', styles[type])} style={{ width: size, height: size }}>
      <Icon className="size-[45%]" strokeWidth={2.4} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Registrar un movimiento (aportar, retirar o registrar intereses)

interface MovementSheetProps {
  open: boolean;
  goal: SavingsGoal | null;
  initialType?: MovementType;
  initialAmount?: number;
  initialDate?: Date;
  onClose: () => void;
  onSaved: (goal: SavingsGoal) => void;
}

export function MovementSheet({ open, goal, initialType = 'deposit', initialAmount, initialDate, onClose, onSaved }: MovementSheetProps) {
  const toast = useToast();
  const [type, setType] = useState<MovementType>(initialType);
  const [amount, setAmount] = useState<number | undefined>(undefined);
  const [date, setDate] = useState<Date>(new Date());
  const [note, setNote] = useState('');
  const [affectsBalance, setAffectsBalance] = useState(true);
  const [balance, setBalance] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [goalExpense, setGoalExpense] = useState<Expense | null>(null);
  const [markExpensePaid, setMarkExpensePaid] = useState(true);
  // Cuentas con saldo: el dinero sale de (o vuelve a) una de ellas
  const [balanceAccounts, setBalanceAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | ''>('');
  const [last, setLast] = useState<SavingsGoal | null>(goal);

  useEffect(() => {
    if (goal) setLast(goal);
  }, [goal]);

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setAmount(initialAmount);
    setDate(initialDate ?? new Date());
    setNote('');
    setAffectsBalance(true);
    setMarkExpensePaid(true);
    setGoalExpense(null);
    setBalanceAccounts([]);
    setAccountId('');
    Promise.all([getAllAccounts(), goal?.id && goal.addToExpenses ? findGoalExpense(goal.id) : Promise.resolve(undefined)])
      .then(([accounts, expense]) => {
        const tracked = accounts.filter(hasBalance);
        setGoalExpense(expense ?? null);
        setBalanceAccounts(tracked);
        // Por defecto: la cuenta del aporte mensual, la última usada o la primera con saldo
        let lastUsed: number | null = null;
        try {
          lastUsed = Number(localStorage.getItem('lastSavingsAccountId')) || null;
        } catch {
          lastUsed = null;
        }
        const preferred = [expense?.accountId, lastUsed].find((id) => tracked.some((a) => a.id === id));
        setAccountId(preferred ?? tracked[0]?.id ?? '');
      })
      .catch(() => setBalanceAccounts([]));
    getCurrentBalance()
      .then((b) => setBalance(b ? b.amount : 0))
      .catch(() => setBalance(null));
  }, [open, initialType, initialAmount, initialDate, goal?.id, goal?.addToExpenses]);

  const g = goal ?? last;
  if (!g) return null;

  const value = amount ?? 0;
  const valid = value > 0 && Number.isFinite(value);
  const tooMuch = type === 'withdrawal' && valid && value > g.currentAmount + 0.005;
  const signed = !valid ? 0 : type === 'withdrawal' ? -value : value;
  const byAccount = balanceAccounts.length > 0;
  const touchesBalance = type !== 'interest' && affectsBalance && (!byAccount || accountId !== '');
  const selectedAccount = balanceAccounts.find((a) => a.id === accountId);
  const showInterest = hasInterest(g) || type === 'interest';
  // Si la meta tiene su aporte en Gastos y ese mes está pendiente, la aportación lo marca como pagado
  const canMarkExpense = type === 'deposit' && goalExpense !== null && isExpenseMonthPending(goalExpense, date);

  const handleSave = async () => {
    if (!valid || tooMuch) return;
    setSaving(true);
    try {
      const updated = await addSavingsMovement(g, {
        type,
        amount: value,
        date,
        note: note.trim() || undefined,
        affectsBalance: touchesBalance,
        accountId: byAccount && touchesBalance ? (accountId as number) : undefined,
        expenseId: canMarkExpense && markExpensePaid ? goalExpense!.id : undefined,
      });
      if (byAccount && touchesBalance) {
        try {
          localStorage.setItem('lastSavingsAccountId', String(accountId));
        } catch {
          // Preferencia de comodidad: si no se puede guardar, no pasa nada
        }
      }
      toast.success(savedMessages[type]);
      onSaved(updated);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el movimiento');
    } finally {
      setSaving(false);
    }
  };

  const preview = (label: React.ReactNode, from: number, to: number) => (
    <div className="flex items-center justify-between gap-2 text-[14px]">
      <span className="min-w-0 truncate text-fg-2">{label}</span>
      <span className="flex shrink-0 items-center gap-1.5">
        <Money value={from} tone="muted" className="font-medium" />
        <ArrowRight className="size-3.5 text-fg-3" />
        <Money value={to} tone={to < 0 ? 'neg' : 'default'} className="font-semibold" animated />
      </span>
    </div>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={movementLabels[type]}
      description={g.name}
      footer={
        <Button size="lg" block loading={saving} disabled={!valid || tooMuch} onClick={handleSave}>
          {type === 'deposit' ? 'Aportar' : type === 'withdrawal' ? 'Retirar' : 'Registrar'} {valid ? formatCurrency(value) : ''}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <Segmented
          ariaLabel="Tipo de movimiento"
          value={type}
          onChange={setType}
          options={(['deposit', 'withdrawal', ...(showInterest ? ['interest'] : [])] as MovementType[]).map((k) => ({ value: k, label: toggleLabels[k] }))}
        />

        <Field label="Importe" htmlFor="mov-amount" error={tooMuch ? `Solo tienes ${formatCurrency(g.currentAmount)} en esta meta` : undefined}>
          <AmountInput id="mov-amount" autoFocus value={amount} onValueChange={setAmount} invalid={tooMuch} className="h-14 text-[22px]" />
        </Field>
        {type === 'deposit' && g.monthlyContribution > 0 && (
          <div className="-mt-2">
            <Chip onClick={() => setAmount(g.monthlyContribution)}>Aporte mensual · {formatCurrency(g.monthlyContribution)}</Chip>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha" htmlFor="mov-date">
            <DateInput id="mov-date" value={date} onChange={(d) => setDate(d || new Date())} />
          </Field>
          <Field label="Nota (opcional)" htmlFor="mov-note">
            <TextInput id="mov-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>

        {type === 'interest' ? (
          <p className="px-1 text-[12.5px] leading-snug text-fg-3">
            Los intereses los abona el banco: suman a la meta y no cambian tu saldo actual. Si el banco te abonó otra cifra, corrige el importe.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <Checkbox
              checked={affectsBalance}
              onChange={setAffectsBalance}
              label={type === 'deposit' ? 'Descontar de mi saldo actual' : 'Devolver a mi saldo actual'}
            />
            {byAccount && affectsBalance && (
              <Field label={type === 'deposit' ? 'Desde la cuenta' : 'A la cuenta'}>
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
                  {balanceAccounts.map((a) => (
                    <Chip key={a.id} selected={accountId === a.id} onClick={() => setAccountId(a.id!)}>
                      <Dot color={a.color} />
                      {a.name}
                      <Money value={a.balance ?? 0} tone="inherit" className="font-medium opacity-70" />
                    </Chip>
                  ))}
                </div>
              </Field>
            )}
          </div>
        )}

        {canMarkExpense && (
          <Checkbox checked={markExpensePaid} onChange={setMarkExpensePaid} label={`Marcar como pagado el aporte de ${monthName(date)} en Gastos`} />
        )}

        <div className="flex flex-col gap-2.5 rounded-[20px] bg-card-2 p-4">
          {preview('Meta', g.currentAmount, g.currentAmount + signed)}
          {touchesBalance && byAccount && selectedAccount && hasBalance(selectedAccount) && preview(selectedAccount.name, selectedAccount.balance, selectedAccount.balance - signed)}
          {touchesBalance && balance !== null && preview('Saldo actual', balance, balance - signed)}
        </div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Historial de movimientos de una meta

interface HistorySheetProps {
  open: boolean;
  goal: SavingsGoal | null;
  onClose: () => void;
  onNewMovement: () => void;
  onChanged: (goal: SavingsGoal) => void;
}

export function HistorySheet({ open, goal, onClose, onNewMovement, onChanged }: HistorySheetProps) {
  const toast = useToast();
  const [movements, setMovements] = useState<SavingsMovement[] | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<SavingsGoal | null>(goal);
  const goalId = goal?.id;
  const currentAmount = goal?.currentAmount;

  useEffect(() => {
    if (goal) setLast(goal);
  }, [goal]);

  useEffect(() => {
    if (!open || !goalId) return;
    setMovements(null);
    setConfirmId(null);
    getSavingsMovements(goalId)
      .then(setMovements)
      .catch(() => setMovements([]));
  }, [open, goalId, currentAmount]);

  const totals = useMemo(() => {
    const sum = (t: MovementType) => (movements ?? []).filter((m) => m.type === t).reduce((s, m) => s + m.amount, 0);
    return { deposit: sum('deposit'), withdrawal: sum('withdrawal'), interest: sum('interest') };
  }, [movements]);

  const g = goal ?? last;
  if (!g) return null;

  const handleUndo = async (m: SavingsMovement) => {
    setBusy(true);
    try {
      const updated = await deleteSavingsMovement(g, m);
      toast.success('Movimiento deshecho');
      onChanged(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo deshacer el movimiento');
    } finally {
      setBusy(false);
      setConfirmId(null);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      title="Movimientos"
      description={
        <>
          {g.name} · <Money value={g.currentAmount} className="font-semibold text-fg-2" />
        </>
      }
      footer={
        <Button size="lg" block icon={<Plus />} onClick={onNewMovement}>
          Nuevo movimiento
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        {movements && movements.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {(['deposit', 'withdrawal', 'interest'] as MovementType[]).map((k) => (
              <div key={k} className="min-w-0 rounded-[18px] bg-card-2 p-3">
                <div className="text-[11.5px] font-medium text-fg-3">{k === 'deposit' ? 'Aportado' : k === 'withdrawal' ? 'Retirado' : 'Intereses'}</div>
                <Money value={totals[k]} className="mt-0.5 block truncate text-[15px] font-bold" />
              </div>
            ))}
          </div>
        )}

        {movements === null ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : movements.length === 0 ? (
          <EmptyState icon={<History />} title="Sin movimientos todavía" description="Las aportaciones, retiradas e intereses que registres aparecerán aquí." />
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            <AnimatePresence initial={false}>
              {movements.map((m) => (
                <motion.div key={m.id} layout exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="flex items-center gap-3 px-4 py-3">
                    <MovementIcon type={m.type} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-semibold">{movementLabels[m.type]}</div>
                      <div className="truncate text-[12.5px] text-fg-3">
                        {longDate(m.date)}
                        {m.affectsBalance && (m.type === 'deposit' ? ' · del saldo actual' : ' · al saldo actual')}
                        {m.note ? ` · ${m.note}` : ''}
                      </div>
                    </div>
                    <Money
                      value={m.type === 'withdrawal' ? -m.amount : m.amount}
                      signed
                      tone={m.type === 'withdrawal' ? 'neg' : m.type === 'interest' ? 'pos' : 'default'}
                      className="text-[14.5px] font-semibold"
                    />
                    <button
                      type="button"
                      aria-label={`Deshacer ${movementLabels[m.type].toLowerCase()} del ${longDate(m.date)}`}
                      title="Deshacer"
                      onClick={() => setConfirmId(confirmId === m.id ? null : m.id!)}
                      className="-mr-1 flex size-9 items-center justify-center rounded-full text-fg-3 transition hover:bg-card-2 hover:text-fg"
                    >
                      <Undo2 className="size-4" />
                    </button>
                  </div>
                  <AnimatePresence initial={false}>
                    {confirmId === m.id && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="flex items-center gap-2 bg-neg-soft px-4 py-3">
                          <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-fg-2">
                            Se quitará {movementLabels[m.type].toLowerCase()} de {formatCurrency(m.amount)} y se ajustará el saldo de la meta
                            {m.affectsBalance ? ' y tu saldo actual' : ''}.
                          </p>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            No
                          </Button>
                          <Button size="sm" variant="danger" loading={busy} onClick={() => handleUndo(m)}>
                            Deshacer
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </Sheet>
  );
}
