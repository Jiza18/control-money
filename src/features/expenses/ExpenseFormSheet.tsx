import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Account, Expense } from '../../db/config';
import { addExpense, updateExpense } from '../../db';
import { getAllAccounts } from '../../db/accountsService';
import { FREQUENCIES, allCategories, categoryShortLabel, categoryStyle, tint } from '../../lib/categories';
import { formatAmountInput, parseAmount } from '../../utils/formatters';
import { Button, Chip, DateInput, Field, AmountInput, Sheet, SheetTitle, TextInput, Dot } from '../../ui';
import { cn } from '../../lib/cn';
import { tap } from '../../lib/haptics';
import { useToast } from '../../contexts/ToastContext';

type Draft = Omit<Expense, 'id'>;

const emptyDraft = (month: Date): Draft => ({
  amount: 0,
  category: '',
  description: '',
  date: month,
  frequency: 'one-time',
  isPaid: false,
  paymentHistory: [],
});

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  expense?: Expense | null;
  selectedMonth: Date;
  prefill?: Partial<Draft>;
}

export default function ExpenseFormSheet({ open, onClose, onSaved, expense: editing, selectedMonth, prefill }: Props) {
  const toast = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(selectedMonth));
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    getAllAccounts()
      .then(setAccounts)
      .catch((error) => console.error('Error loading accounts:', error));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setShowErrors(false);
    if (editing) {
      const { id, ...data } = editing;
      void id;
      setDraft({
        ...data,
        date: new Date(data.date),
        nextPaymentDate: data.nextPaymentDate ? new Date(data.nextPaymentDate) : undefined,
        paymentHistory: data.paymentHistory || [],
      });
      setAmountText(formatAmountInput(data.amount));
    } else {
      const next: Draft = {
        amount: prefill?.amount ?? 0,
        category: prefill?.category ?? '',
        description: prefill?.description ?? '',
        date: prefill?.date ? new Date(prefill.date as unknown as string) : selectedMonth,
        frequency: prefill?.frequency ?? 'one-time',
        isPaid: prefill?.isPaid ?? false,
        paymentHistory: [],
      };
      setDraft(next);
      setAmountText(next.amount ? formatAmountInput(next.amount) : '');
    }
  }, [open, editing, selectedMonth, prefill]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const isLoan = draft.category === 'Préstamos' && draft.frequency !== 'one-time';
  const errors = {
    amount: !(draft.amount > 0),
    description: !draft.description.trim(),
    category: !draft.category,
    duration: isLoan && !(draft.duration && draft.duration > 0),
  };
  const invalid = Object.values(errors).some(Boolean);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (invalid) {
      setShowErrors(true);
      tap(20);
      return;
    }
    setSaving(true);
    try {
      const currentDate = selectedMonth;
      const expense: Draft = { ...draft, description: draft.description.trim() };
      if (editing?.id) {
        if (expense.frequency !== 'one-time') {
          // Al editar un recurrente, el importe se fija también en el registro del mes que se está viendo
          const record = expense.paymentHistory?.find((r) => {
            const d = new Date(r.date);
            return d.getMonth() === currentDate.getMonth() && d.getFullYear() === currentDate.getFullYear();
          });
          if (record) {
            expense.paymentHistory = expense.paymentHistory?.map((r) => (r === record ? { ...r, amount: expense.amount } : r));
          } else {
            expense.paymentHistory = [...(expense.paymentHistory || []), { date: currentDate, isPaid: false, amount: expense.amount }];
          }
        }
        await updateExpense({ ...expense, id: editing.id });
        toast.success('Gasto actualizado');
      } else {
        if (expense.frequency !== 'one-time') {
          expense.paymentHistory = Array.from({ length: 12 }, (_, i) => {
            const date = new Date(currentDate);
            date.setMonth(currentDate.getMonth() + i);
            return { date, isPaid: false, amount: expense.amount };
          });
        }
        await addExpense(expense);
        toast.success('Gasto añadido');
      }
      tap(12);
      onSaved();
      onClose();
    } catch (error) {
      console.error('Error saving expense:', error);
      toast.error('No se pudo guardar el gasto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      header={
        <div className="flex items-center justify-between px-5 pt-2 pb-1 lg:pt-5">
          <button type="button" onClick={onClose} className="h-10 px-1 text-[15px] font-medium text-fg-2 hover:text-fg">
            Cancelar
          </button>
          <SheetTitle className="text-[16px] font-semibold">{editing ? 'Editar gasto' : 'Nuevo gasto'}</SheetTitle>
          <span className="w-[68px]" aria-hidden />
        </div>
      }
      footer={
        <Button size="lg" block loading={saving} onClick={() => handleSubmit()}>
          {editing ? 'Guardar cambios' : 'Guardar gasto'}
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-6 pt-2" noValidate>
        {/* Importe grande */}
        <div className="flex flex-col items-center gap-1 pt-3 pb-1">
          <span className="text-[13px] font-medium text-fg-3">Importe</span>
          <div className="flex items-baseline justify-center">
            <input
              ref={amountRef}
              autoFocus={!editing}
              aria-label="Importe"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amountText}
              onChange={(e) => {
                const next = e.target.value.replace(/[^\d.,]/g, '');
                setAmountText(next);
                const parsed = parseAmount(next);
                if (parsed !== null) set('amount', parsed ?? 0);
              }}
              style={{ width: `${Math.max(amountText.length, 1) + 0.6}ch` }}
              className={cn(
                'tabular min-w-[2ch] bg-transparent text-center text-[52px] leading-none font-bold tracking-[-0.04em] outline-none placeholder:text-fg-3/60',
                showErrors && errors.amount ? 'text-neg' : 'text-fg'
              )}
            />
            <span className="ml-1 text-[32px] font-semibold text-fg-3">€</span>
          </div>
          {showErrors && errors.amount && <span className="text-[12.5px] font-medium text-neg">Escribe un importe</span>}
        </div>

        <Field label="Descripción" htmlFor="exp-desc" error={showErrors && errors.description ? 'Añade una descripción' : undefined}>
          <TextInput
            id="exp-desc"
            placeholder="Alquiler, supermercado, gasolina…"
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            invalid={showErrors && errors.description}
            enterKeyHint="done"
          />
        </Field>

        {/* Categorías */}
        <Field label="Categoría" error={showErrors && errors.category ? 'Elige una categoría' : undefined}>
          <div className="grid grid-cols-4 gap-2">
            {allCategories().map((c) => {
              const { icon: Icon, color } = categoryStyle(c);
              const selected = draft.category === c;
              return (
                <motion.button
                  key={c}
                  type="button"
                  whileTap={{ scale: 0.93 }}
                  onClick={() => {
                    tap(5);
                    set('category', c);
                  }}
                  aria-pressed={selected}
                  className={cn(
                    'relative flex flex-col items-center gap-1.5 rounded-2xl border px-1 pt-3 pb-2.5 transition-colors',
                    selected ? 'border-transparent' : 'border-line bg-card-2/60 hover:bg-card-2'
                  )}
                  style={selected ? { background: tint(color, 0.14), boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}
                >
                  <span
                    className="flex size-9 items-center justify-center rounded-xl"
                    style={{ background: selected ? color : tint(color, 0.14), color: selected ? '#fff' : color }}
                  >
                    <Icon className="size-[18px]" strokeWidth={2.2} />
                  </span>
                  <span className={cn('w-full truncate text-center text-[11.5px] font-semibold', selected ? 'text-fg' : 'text-fg-2')}>
                    {categoryShortLabel(c)}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </Field>

        <Field label="Frecuencia">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {FREQUENCIES.map((f) => (
              <Chip key={f.value} selected={draft.frequency === f.value} onClick={() => set('frequency', f.value)}>
                {f.label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field
          label={draft.frequency === 'one-time' ? 'Fecha del gasto' : 'Fecha del primer pago'}
          htmlFor="exp-date"
          hint={draft.frequency === 'one-time' ? undefined : 'Se repetirá con la frecuencia elegida.'}
        >
          <DateInput id="exp-date" value={draft.date} onChange={(d) => d && set('date', d)} required />
        </Field>

        {isLoan && (
          <Field
            label="Duración del préstamo"
            htmlFor="exp-duration"
            hint="Número de meses durante los que se pagará"
            error={showErrors && errors.duration ? 'Indica los meses' : undefined}
          >
            <AmountInput
              id="exp-duration"
              integer
              suffix="meses"
              value={draft.duration}
              onValueChange={(v) => set('duration', v)}
              invalid={showErrors && errors.duration}
            />
          </Field>
        )}

        <Field label="Cuenta" hint={accounts.length === 0 ? 'Crea cuentas en Ajustes para saber con qué pagas cada gasto.' : undefined}>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
            <Chip selected={draft.accountId == null} onClick={() => set('accountId', undefined)}>
              Sin cuenta
            </Chip>
            {accounts.map((a) => (
              <Chip key={a.id} selected={draft.accountId === a.id} onClick={() => set('accountId', a.id)}>
                <Dot color={a.color} />
                {a.name}
              </Chip>
            ))}
          </div>
        </Field>

        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
