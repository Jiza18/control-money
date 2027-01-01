import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Delete, PenLine, ScanLine, Target } from 'lucide-react';
import { toast } from 'sonner';
import type { Account } from '../../db/config';
import { getAllAccounts } from '../../db/accountsService';
import { hasAccountBalances, hasBalance } from '../../db/accountBalances';
import { addQuickExpense, deleteExpenseWithRefund, getFrequentExpenses, type FrequentExpense } from '../../db/quickExpenses';
import { addIncome, addTransfer, deleteMovement } from '../../db/movementsService';
import { allCategories, categoryShortLabel, categoryStyle, tint } from '../../lib/categories';
import { notifyExpensesChanged } from '../../lib/events';
import { formatCurrency } from '../../utils/formatters';
import { Button, Chip, Dot, Notice, Sheet, SheetTitle, Segmented } from '../../ui';
import { cn } from '../../lib/cn';
import { tap } from '../../lib/haptics';

type Mode = 'expense' | 'income' | 'transfer';

interface Props {
  open: boolean;
  onClose: () => void;
  onDetailed: () => void;
  onScan: () => void;
  onGoal: () => void;
}

const LAST_ACCOUNT_KEY = 'lastQuickAccountId';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'] as const;

const readLastAccount = () => {
  const v = Number(localStorage.getItem(LAST_ACCOUNT_KEY));
  return Number.isFinite(v) && v > 0 ? v : undefined;
};

// Texto del teclado → número (coma decimal, máximo 2 decimales)
const toNumber = (text: string) => (text ? Number(text.replace(',', '.')) : 0);

// Apunte rápido: gasto del día (ya pagado), ingreso extra o traspaso entre cuentas
export default function QuickEntrySheet({ open, onClose, onDetailed, onScan, onGoal }: Props) {
  const [mode, setMode] = useState<Mode>('expense');
  const [text, setText] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<number | undefined>();
  const [toAccountId, setToAccountId] = useState<number | undefined>();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [frequent, setFrequent] = useState<FrequentExpense[]>([]);
  const [saving, setSaving] = useState(false);
  const [shake, setShake] = useState(0);
  // Escribiendo con el teclado del móvil: el teclado numérico propio se oculta para dejar sitio
  const [typing, setTyping] = useState(false);

  const amount = toNumber(text);
  const tracked = useMemo(() => accounts.filter(hasBalance), [accounts]);
  const byAccount = hasAccountBalances(accounts);

  useEffect(() => {
    if (!open) return;
    setText('');
    setDescription('');
    setCategory(null);
    setMode('expense');
    setTyping(false);
    Promise.all([getAllAccounts(), getFrequentExpenses()])
      .then(([acc, freq]) => {
        setAccounts(acc);
        setFrequent(freq);
        const last = readLastAccount();
        const fallback = acc.find(hasBalance)?.id ?? acc[0]?.id;
        const initial = last && acc.some((a) => a.id === last) ? last : fallback;
        setAccountId(initial);
        setToAccountId(acc.find((a) => hasBalance(a) && a.id !== initial)?.id);
      })
      .catch((error) => console.error('Error loading quick entry data:', error));
  }, [open]);

  const press = (key: (typeof KEYS)[number]) => {
    tap(4);
    setText((t) => {
      if (key === 'del') return t.slice(0, -1);
      if (key === ',') return t.includes(',') ? t : (t || '0') + ',';
      const [int, dec] = t.split(',');
      if (dec !== undefined && dec.length >= 2) return t;
      if (dec === undefined && int.replace(/^0/, '').length >= 6) return t;
      if (t === '0') return key;
      return t + key;
    });
  };

  // Teclado físico (escritorio)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (/^\d$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
      else if (e.key === ',' || e.key === '.') press(',');
      else if (e.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const needAmount = () => {
    if (amount > 0) return false;
    setShake((s) => s + 1);
    tap(20);
    return true;
  };

  const remember = (id?: number) => {
    if (id != null) localStorage.setItem(LAST_ACCOUNT_KEY, String(id));
  };

  const saveExpense = async (over?: { description: string; category: string; accountId?: number }) => {
    if (needAmount()) return;
    const cat = over?.category ?? category;
    if (!cat) {
      toast.info('Elige una categoría o un habitual');
      return;
    }
    const acc = over ? over.accountId ?? accountId : accountId;
    setSaving(true);
    try {
      const { expense, deducted } = await addQuickExpense({ amount, description: over?.description ?? description, category: cat, accountId: acc });
      remember(acc);
      notifyExpensesChanged();
      tap(12);
      const accName = accounts.find((a) => a.id === acc)?.name;
      toast.success(`${expense.description} · ${formatCurrency(amount)}`, {
        description: deducted && accName ? `Descontado de ${accName}` : 'Apuntado como pagado',
        action: {
          label: 'Deshacer',
          onClick: async () => {
            await deleteExpenseWithRefund(expense);
            notifyExpensesChanged();
          },
        },
      });
      onClose();
    } catch (error) {
      console.error('Error saving quick expense:', error);
      toast.error('No se pudo guardar el gasto');
    } finally {
      setSaving(false);
    }
  };

  const saveIncome = async () => {
    if (needAmount()) return;
    setSaving(true);
    try {
      const movement = await addIncome({ amount, description, accountId: byAccount ? accountId : undefined });
      remember(movement.accountId);
      tap(12);
      const accName = accounts.find((a) => a.id === movement.accountId)?.name;
      toast.success(`+${formatCurrency(amount)} · ${movement.description}`, {
        description: accName ? `Sumado a ${accName}` : 'Sumado a tu saldo',
        action: { label: 'Deshacer', onClick: () => deleteMovement(movement) },
      });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el ingreso');
    } finally {
      setSaving(false);
    }
  };

  const saveTransfer = async () => {
    if (needAmount()) return;
    if (accountId == null || toAccountId == null) {
      toast.info('Elige la cuenta de origen y la de destino');
      return;
    }
    setSaving(true);
    try {
      const movement = await addTransfer({ amount, fromAccountId: accountId, toAccountId });
      tap(12);
      toast.success(`Traspaso de ${formatCurrency(amount)}`, {
        description: movement.description,
        action: { label: 'Deshacer', onClick: () => deleteMovement(movement) },
      });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo hacer el traspaso');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => (mode === 'expense' ? saveExpense() : mode === 'income' ? saveIncome() : saveTransfer());

  const accountChips = (selected: number | undefined, onPick: (id: number) => void, list: Account[], label: string, exclude?: number) => (
    <div className="flex flex-col gap-1.5">
      <span className="px-1 text-[12px] font-semibold text-fg-3">{label}</span>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
        {list
          .filter((a) => a.id !== exclude)
          .map((a) => (
            <Chip key={a.id} selected={selected === a.id} onClick={() => onPick(a.id!)}>
              <Dot color={a.color} />
              {a.name}
            </Chip>
          ))}
      </div>
    </div>
  );

  const [intPart, decPart] = (text || '0').split(',');
  const submitLabel = mode === 'expense' ? 'Guardar gasto' : mode === 'income' ? 'Añadir ingreso' : 'Hacer traspaso';
  const canTransfer = tracked.length >= 2;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      header={
        <div className="px-5 pt-2 pb-1 lg:pt-5">
          <SheetTitle className="sr-only">Apuntar</SheetTitle>
          <Segmented<Mode>
            ariaLabel="Qué quieres apuntar"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'expense', label: 'Gasto' },
              { value: 'income', label: 'Ingreso' },
              { value: 'transfer', label: 'Traspaso' },
            ]}
          />
        </div>
      }
      footer={
        <div className="flex flex-col gap-3">
          <div className={cn('grid grid-cols-3 gap-1.5', typing && 'hidden')} role="group" aria-label="Teclado numérico">
            {KEYS.map((k) => (
              <motion.button
                key={k}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => press(k)}
                aria-label={k === 'del' ? 'Borrar' : k === ',' ? 'Coma' : k}
                className="flex h-[50px] items-center justify-center rounded-2xl bg-card-2 text-[22px] font-semibold text-fg transition-colors active:bg-card-3"
              >
                {k === 'del' ? <Delete className="size-6" /> : k}
              </motion.button>
            ))}
          </div>
          <Button size="lg" block loading={saving} disabled={mode === 'transfer' && !canTransfer} onClick={submit}>
            {submitLabel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        {/* Importe */}
        <motion.div
          key={shake}
          animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
          transition={{ duration: 0.35 }}
          className="flex items-baseline justify-center pt-1"
          aria-live="polite"
          aria-label={`Importe ${text || '0'} euros`}
        >
          <span className={cn('tabular text-[52px] leading-none font-bold tracking-[-0.04em]', text ? 'text-fg' : 'text-fg-3/60')}>
            {mode === 'income' && text ? '+' : ''}
            {Number(intPart).toLocaleString('es-ES')}
            {decPart !== undefined && <span>,{decPart}</span>}
          </span>
          <span className="ml-1 text-[30px] font-semibold text-fg-3">€</span>
        </motion.div>

        <AnimatePresence mode="wait" initial={false}>
          {mode === 'expense' && (
            <motion.div key="expense" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              {frequent.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="px-1 text-[12px] font-semibold text-fg-3">Habituales · toca para guardar</span>
                  <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
                    {frequent.map((f) => {
                      const { icon: Icon, color } = categoryStyle(f.category);
                      const acc = accounts.find((a) => a.id === f.accountId);
                      return (
                        <motion.button
                          key={`${f.description}|${f.category}|${f.accountId ?? ''}`}
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          disabled={saving}
                          onClick={() => {
                            if (amount > 0) {
                              saveExpense({ description: f.description, category: f.category, accountId: f.accountId });
                            } else {
                              // Sin importe: rellena y propone el último importe
                              setDescription(f.description);
                              setCategory(f.category);
                              if (f.accountId != null) setAccountId(f.accountId);
                              setText(String(f.lastAmount).replace('.', ','));
                            }
                          }}
                          className="flex shrink-0 items-center gap-2 rounded-2xl border border-line bg-card-2/60 py-2 pr-3.5 pl-2 text-left"
                        >
                          <span className="flex size-8 items-center justify-center rounded-xl" style={{ background: tint(color, 0.16), color }}>
                            <Icon className="size-4" strokeWidth={2.2} />
                          </span>
                          <span>
                            <span className="block max-w-[140px] truncate text-[13.5px] font-semibold">{f.description}</span>
                            {acc && <span className="block text-[11.5px] text-fg-3">{acc.name}</span>}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              <input
                aria-label="Descripción del gasto"
                placeholder="¿En qué? (opcional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                enterKeyHint="done"
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className="h-11 rounded-2xl border border-line bg-card px-4 text-[16px] outline-none placeholder:text-fg-3 focus:ring-4 focus:ring-accent-soft"
              />

              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-[12px] font-semibold text-fg-3">Categoría</span>
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
                  {allCategories()
                    .filter((c) => c !== 'Ahorro' && c !== 'Préstamos')
                    .map((c) => {
                      const { icon: Icon, color } = categoryStyle(c);
                      const selected = category === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setCategory(selected ? null : c)}
                          className={cn(
                            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border pr-3.5 pl-1.5 text-[13px] font-semibold whitespace-nowrap transition-all active:scale-95',
                            selected ? 'border-transparent text-fg' : 'border-line-strong text-fg-2'
                          )}
                          style={selected ? { background: tint(color, 0.16), boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}
                        >
                          <span className="flex size-6 items-center justify-center rounded-full" style={{ background: selected ? color : tint(color, 0.14), color: selected ? '#fff' : color }}>
                            <Icon className="size-3.5" strokeWidth={2.4} />
                          </span>
                          {categoryShortLabel(c)}
                        </button>
                      );
                    })}
                </div>
              </div>

              {accounts.length > 0 && accountChips(accountId, setAccountId, accounts, 'Pagado con')}

              <div className="grid grid-cols-3 gap-2">
                <QuickLink icon={<ScanLine />} label="Escanear" onClick={onScan} />
                <QuickLink icon={<PenLine />} label="Fijo o detallado" onClick={onDetailed} />
                <QuickLink icon={<Target />} label="Meta de ahorro" onClick={onGoal} />
              </div>
            </motion.div>
          )}

          {mode === 'income' && (
            <motion.div key="income" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              <input
                aria-label="Concepto del ingreso"
                placeholder="Bizum, reembolso, guardias…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                enterKeyHint="done"
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className="h-11 rounded-2xl border border-line bg-card px-4 text-[16px] outline-none placeholder:text-fg-3 focus:ring-4 focus:ring-accent-soft"
              />
              {byAccount ? (
                accountChips(accountId, setAccountId, tracked, 'Entra en')
              ) : (
                <p className="px-1 text-[13px] text-fg-3">Se sumará a tu saldo actual.</p>
              )}
              <p className="px-1 text-[12.5px] leading-snug text-fg-3">Para dinero que entra aparte de la nómina. La nómina se aplica desde Inicio.</p>
            </motion.div>
          )}

          {mode === 'transfer' && (
            <motion.div key="transfer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              {canTransfer ? (
                <>
                  {accountChips(
                    accountId,
                    (id) => {
                      setAccountId(id);
                      if (id === toAccountId) setToAccountId(tracked.find((a) => a.id !== id)?.id);
                    },
                    tracked,
                    'Desde'
                  )}
                  <div className="flex justify-center text-fg-3" aria-hidden>
                    <ArrowRight className="size-5 rotate-90" />
                  </div>
                  {accountChips(toAccountId, setToAccountId, tracked, 'Hacia', accountId)}
                </>
              ) : (
                <Notice tone="info">Para hacer traspasos necesitas al menos dos cuentas con saldo. Ponles saldo en Ajustes → Saldo e ingresos.</Notice>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Sheet>
  );
}

function QuickLink({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-card-2/40 px-2 py-2.5 text-[12px] font-semibold text-fg-2 transition-colors hover:bg-card-2 [&_svg]:size-[18px]"
    >
      {icon}
      {label}
    </button>
  );
}
