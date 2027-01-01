import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, CreditCard, Pencil, PiggyBank, Repeat, Tag, Timer, Trash2 } from 'lucide-react';
import type { Account, Expense } from '../../db/config';
import { deleteExpenseWithRefund } from '../../db/quickExpenses';
import { frequencyLabel } from '../../lib/categories';
import { longDate, monthName } from '../../lib/dates';
import { notifyExpensesChanged } from '../../lib/events';
import { Badge, Button, CategoryIcon, Dot, Money, Sheet, SheetTitle, AmountInput, Field } from '../../ui';
import { useActions } from '../shell/ActionsContext';
import { useToast } from '../../contexts/ToastContext';
import { isPaidIn } from './monthMath';
import { saveAmount, type AmountScope } from './expenseActions';
import { cn } from '../../lib/cn';

type Mode = 'view' | 'amount' | 'delete';

interface Props {
  expense: Expense | null;
  month: Date;
  accounts: Account[];
  onClose: () => void;
  onToggle: (expense: Expense) => Promise<void> | void;
  onChanged?: (expense: Expense) => void;
  initialMode?: Mode;
}

// Detalle de un gasto del mes: pagar, cambiar importe (con alcance), editar o eliminar
export default function ExpenseDetailSheet({ expense, month, accounts, onClose, onToggle, onChanged, initialMode = 'view' }: Props) {
  const toast = useToast();
  const { openExpenseForm } = useActions();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [amount, setAmount] = useState<number | undefined>(undefined);
  const [scope, setScope] = useState<AmountScope>('month');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Expense | null>(expense);

  // Mantiene el contenido mientras el sheet se cierra
  useEffect(() => {
    if (expense) setLast(expense);
  }, [expense]);

  useEffect(() => {
    if (expense) {
      setMode(initialMode);
      setAmount(expense.amount);
      setScope('month');
    }
    // Solo al abrir otro gasto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expense?.id, initialMode]);

  const e = expense ?? last;
  if (!e) return null;

  const paid = isPaidIn(e, month);
  const account = e.accountId != null ? accounts.find((a) => a.id === e.accountId) : undefined;
  const recurring = e.frequency !== 'one-time';

  const handleAmount = async () => {
    if (amount === undefined || Number.isNaN(amount)) return;
    setBusy(true);
    try {
      const updated = await saveAmount(e, amount, scope, month);
      onChanged?.(updated);
      toast.success('Importe actualizado');
      setMode('view');
    } catch (error) {
      console.error('Error updating expense amount:', error);
      toast.error('No se pudo cambiar el importe');
      notifyExpensesChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!e.id) return;
    setBusy(true);
    try {
      await deleteExpenseWithRefund(e);
      notifyExpensesChanged();
      toast.success('Gasto eliminado');
      onClose();
    } catch (error) {
      console.error('Error deleting expense:', error);
      toast.error('No se pudo eliminar el gasto');
    } finally {
      setBusy(false);
    }
  };

  const details = [
    { icon: Tag, label: 'Categoría', value: e.category },
    { icon: Repeat, label: 'Frecuencia', value: frequencyLabel(e.frequency) },
    { icon: CalendarDays, label: recurring ? 'Primer pago' : 'Fecha', value: longDate(e.date) },
    {
      icon: CreditCard,
      label: 'Cuenta',
      value: account ? (
        <span className="inline-flex items-center gap-1.5">
          <Dot color={account.color} />
          {account.name}
        </span>
      ) : (
        'Sin cuenta'
      ),
    },
    ...(e.duration ? [{ icon: Timer, label: 'Duración', value: `${e.duration} meses` }] : []),
    ...(e.savingsGoalId ? [{ icon: PiggyBank, label: 'Ahorro', value: 'Al pagarlo se aporta a la meta' }] : []),
  ];

  return (
    <Sheet
      open={Boolean(expense)}
      onClose={onClose}
      header={
        <div className="flex flex-col items-center px-5 pt-3 pb-2 text-center lg:pt-7">
          <CategoryIcon category={e.category} size={60} />
          <SheetTitle className="mt-3 max-w-full truncate text-[19px] font-semibold tracking-tight">{e.description}</SheetTitle>
          <Money value={e.amount} animated splitDecimals className="mt-1 block text-[40px] leading-tight font-bold tracking-[-0.04em]" />
          <div className="mt-2 flex items-center gap-1.5">
            <Badge tone={paid ? 'pos' : 'warn'}>{paid ? 'Pagado' : 'Pendiente'}</Badge>
            <Badge>{monthName(month)}</Badge>
          </div>
        </div>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'view' && (
          <motion.div key="view" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="flex flex-col gap-4 pt-3">
            <Button
              size="lg"
              block
              variant={paid ? 'secondary' : 'primary'}
              onClick={async () => {
                setBusy(true);
                await onToggle(e);
                setBusy(false);
              }}
              loading={busy}
            >
              {paid ? 'Marcar como pendiente' : 'Marcar como pagado'}
            </Button>

            <div className="card divide-y divide-line overflow-hidden">
              {details.map((d) => (
                <div key={d.label} className="flex items-center gap-3 px-4 py-3 text-[14.5px]">
                  <d.icon className="size-[18px] shrink-0 text-fg-3" />
                  <span className="text-fg-2">{d.label}</span>
                  <span className="ml-auto min-w-0 truncate text-right font-medium">{d.value}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <ActionTile label="Importe" onClick={() => setMode('amount')} glyph="€" />
              <ActionTile
                label="Editar"
                onClick={() => {
                  onClose();
                  openExpenseForm({ expense: e, month });
                }}
                glyph={<Pencil className="size-5" />}
              />
              <ActionTile label="Eliminar" danger onClick={() => setMode('delete')} glyph={<Trash2 className="size-5" />} />
            </div>
          </motion.div>
        )}

        {mode === 'amount' && (
          <motion.div key="amount" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.18 }} className="flex flex-col gap-4 pt-3">
            <Field label="Nuevo importe" htmlFor="amount-edit">
              <AmountInput id="amount-edit" autoFocus value={amount} onValueChange={setAmount} className="h-14 text-[22px]" onKeyDown={(ev) => ev.key === 'Enter' && handleAmount()} />
            </Field>
            {recurring && (
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Aplicar el cambio a">
                <span className="px-1 text-[13px] font-medium text-fg-2">Aplicar el cambio a</span>
                {(
                  [
                    { value: 'month', label: `Solo ${monthName(month)}`, hint: 'El resto de meses mantiene el importe actual' },
                    { value: 'forward', label: `${monthName(month).replace(/^./, (c) => c.toUpperCase())} y los siguientes`, hint: 'Cambia el importe base del gasto' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={scope === opt.value}
                    onClick={() => setScope(opt.value)}
                    className={cn(
                      'flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors',
                      scope === opt.value ? 'border-fg bg-card-2' : 'border-line hover:bg-card-2/60'
                    )}
                  >
                    <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2', scope === opt.value ? 'border-fg' : 'border-line-strong')}>
                      {scope === opt.value && <span className="size-2.5 rounded-full bg-fg" />}
                    </span>
                    <span>
                      <span className="block text-[14.5px] font-semibold">{opt.label}</span>
                      <span className="block text-[12.5px] text-fg-3">{opt.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" onClick={() => setMode('view')}>
                Cancelar
              </Button>
              <Button size="lg" loading={busy} disabled={amount === undefined} onClick={handleAmount}>
                Guardar
              </Button>
            </div>
          </motion.div>
        )}

        {mode === 'delete' && (
          <motion.div key="delete" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="flex flex-col gap-4 pt-3">
            <div className="rounded-[20px] bg-neg-soft p-4 text-center">
              <p className="text-[15px] font-semibold text-neg">¿Eliminar este gasto?</p>
              <p className="mt-1 text-[13px] leading-snug text-fg-2">
                {recurring ? 'Se borrará en todos los meses. ' : ''}Esta acción no se puede deshacer.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" onClick={() => setMode('view')}>
                Cancelar
              </Button>
              <Button variant="danger" size="lg" loading={busy} onClick={handleDelete}>
                Eliminar
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

function ActionTile({ label, onClick, glyph, danger }: { label: string; onClick: () => void; glyph: React.ReactNode; danger?: boolean }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-[20px] bg-card-2 py-3.5 text-[12.5px] font-semibold transition-colors hover:bg-card-3',
        danger ? 'text-neg' : 'text-fg'
      )}
    >
      <span className="flex size-6 items-center justify-center text-[19px] leading-none font-bold">{glyph}</span>
      {label}
    </motion.button>
  );
}
