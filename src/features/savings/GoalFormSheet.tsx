import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { addMonths, differenceInCalendarMonths, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Sparkles } from 'lucide-react';
import type { InterestFrequency, SavingsGoal } from '../../db/config';
import { addSavingsGoal, updateSavingsGoal } from '../../db';
import { FREQUENCY_LABELS, hasInterest, monthsToTarget, requiredMonthlyContribution } from '../../db/savingsInterest';
import { syncGoalExpense } from '../../db/savingsMovementsService';
import { formatCurrency } from '../../utils/formatters';
import { AmountInput, Button, Chip, DateInput, Field, Segmented, Sheet, Switch, TextArea, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { formatMonths } from './format';

type GoalForm = Omit<SavingsGoal, 'id'> & { calculateByDate?: boolean; withInterest?: boolean };

const emptyForm = (): GoalForm => ({
  name: '',
  description: '',
  targetAmount: 0,
  currentAmount: 0,
  monthlyContribution: 0,
  startDate: new Date(),
  completed: false,
  calculateByDate: false,
  withInterest: false,
  interestFrequency: 'annual',
  addToExpenses: false,
});

interface Props {
  open: boolean;
  goal: SavingsGoal | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function GoalFormSheet({ open, goal, onClose, onSaved }: Props) {
  const toast = useToast();
  const [form, setForm] = useState<GoalForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowErrors(false);
    if (goal) {
      setForm({
        name: goal.name,
        description: goal.description,
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        monthlyContribution: goal.monthlyContribution,
        startDate: new Date(goal.startDate),
        targetDate: goal.targetDate ? new Date(goal.targetDate) : undefined,
        completed: goal.completed,
        calculateByDate: false,
        withInterest: hasInterest(goal),
        interestRate: goal.interestRate,
        interestFrequency: goal.interestFrequency ?? 'annual',
        interestTaxRate: goal.interestTaxRate,
        addToExpenses: goal.addToExpenses ?? false,
      });
    } else {
      setForm(emptyForm());
    }
  }, [open, goal]);

  const set = <K extends keyof GoalForm>(key: K, value: GoalForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const interestConfig =
    form.withInterest && (form.interestRate ?? 0) > 0
      ? { interestRate: form.interestRate, interestFrequency: form.interestFrequency ?? 'annual', interestTaxRate: form.interestTaxRate || undefined }
      : { interestRate: undefined, interestFrequency: undefined, interestTaxRate: undefined };

  // Vista previa en vivo de lo que se calculará al guardar
  const preview = (() => {
    if (!(form.targetAmount > 0)) return null;
    const today = new Date();
    if (form.calculateByDate) {
      if (!form.targetDate) return null;
      const months = Math.max(differenceInCalendarMonths(form.targetDate, today), 1);
      const monthly = requiredMonthlyContribution(form.currentAmount, form.targetAmount, months, interestConfig);
      return `Tendrás que aportar ${formatCurrency(monthly)} al mes`;
    }
    const months = monthsToTarget(form.currentAmount, form.targetAmount, form.monthlyContribution, interestConfig);
    if (months === null) return 'Sin aporte ni intereses no hay fecha estimada';
    if (months === 0) return 'Ya tienes el objetivo conseguido';
    return `Lo conseguirás en ${formatMonths(months)} (${format(addMonths(today, months), 'MMMM yyyy', { locale: es })})`;
  })();

  const errors = {
    name: !form.name.trim(),
    target: !(form.targetAmount > 0),
    rate: Boolean(form.withInterest) && !((form.interestRate ?? 0) > 0),
    date: Boolean(form.calculateByDate) && !form.targetDate,
  };
  const invalid = Object.values(errors).some(Boolean);

  const handleSubmit = async () => {
    if (invalid) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      const { calculateByDate, withInterest, ...goalData } = form;
      void withInterest;
      Object.assign(goalData, interestConfig);
      goalData.name = goalData.name.trim();

      const today = new Date();
      if (calculateByDate && form.targetDate) {
        const months = Math.max(differenceInCalendarMonths(form.targetDate, today), 1);
        goalData.monthlyContribution = requiredMonthlyContribution(form.currentAmount, form.targetAmount, months, interestConfig);
      } else {
        // Fecha estimada con el aporte y los intereses; sin ninguno de los dos no hay fecha
        const months = monthsToTarget(form.currentAmount, form.targetAmount, form.monthlyContribution, interestConfig);
        goalData.targetDate = months === null ? undefined : addMonths(today, months);
      }
      goalData.completed = goalData.targetAmount > 0 && goalData.currentAmount >= goalData.targetAmount;

      const saved = goal?.id ? await updateSavingsGoal({ ...goalData, id: goal.id }) : await addSavingsGoal(goalData);
      // Crea, actualiza o quita el gasto fijo del aporte mensual en Gastos
      await syncGoalExpense(saved);
      toast.success(
        goalData.addToExpenses && goalData.monthlyContribution > 0 && !goalData.completed
          ? 'Meta guardada · aporte mensual añadido a Gastos'
          : 'Meta guardada'
      );
      document.dispatchEvent(new Event('expenseAdded'));
      onSaved();
      onClose();
    } catch (error) {
      console.error('Error guardando objetivo de ahorro', error);
      toast.error('No se pudo guardar la meta');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      title={goal ? 'Editar meta' : 'Nueva meta de ahorro'}
      description="Indica el aporte mensual o una fecha objetivo y calculamos el resto."
      footer={
        <Button size="lg" block loading={saving} onClick={handleSubmit}>
          {goal ? 'Guardar cambios' : 'Crear meta'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <Field label="Nombre" htmlFor="goal-name" error={showErrors && errors.name ? 'Ponle un nombre' : undefined}>
          <TextInput id="goal-name" autoFocus={!goal} placeholder="Viaje a Japón, colchón, coche…" value={form.name} onChange={(e) => set('name', e.target.value)} invalid={showErrors && errors.name} />
        </Field>
        <Field label="Descripción (opcional)" htmlFor="goal-desc">
          <TextArea id="goal-desc" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} className="min-h-[72px]" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Objetivo" htmlFor="goal-target" error={showErrors && errors.target ? 'Indica el objetivo' : undefined}>
            <AmountInput id="goal-target" value={form.targetAmount} onValueChange={(v) => set('targetAmount', v ?? 0)} invalid={showErrors && errors.target} />
          </Field>
          <Field label={goal ? 'Saldo actual' : 'Ya tengo'} htmlFor="goal-current">
            <AmountInput id="goal-current" placeholder="0" value={form.currentAmount} onValueChange={(v) => set('currentAmount', v ?? 0)} />
          </Field>
        </div>
        {goal && <p className="-mt-3 px-1 text-[12.5px] text-fg-3">El saldo solo se toca para corregir. Para añadir dinero usa «Aportar».</p>}

        <div className="flex flex-col gap-3 rounded-[22px] bg-card-2/60 p-4">
          <Segmented
            size="sm"
            value={form.calculateByDate ? 'date' : 'monthly'}
            onChange={(v) => set('calculateByDate', v === 'date')}
            options={[
              { value: 'monthly', label: 'Por aporte mensual' },
              { value: 'date', label: 'Por fecha objetivo' },
            ]}
          />
          <AnimatePresence mode="wait" initial={false}>
            {form.calculateByDate ? (
              <motion.div key="date" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Field label="Fecha objetivo" htmlFor="goal-target-date" error={showErrors && errors.date ? 'Elige una fecha' : undefined}>
                  <DateInput id="goal-target-date" value={form.targetDate} min={form.startDate} onChange={(d) => set('targetDate', d)} />
                </Field>
              </motion.div>
            ) : (
              <motion.div key="monthly" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Field label="Aporte mensual" htmlFor="goal-monthly">
                  <AmountInput id="goal-monthly" placeholder="0" suffix="€/mes" value={form.monthlyContribution} onValueChange={(v) => set('monthlyContribution', v ?? 0)} className="pr-16" />
                </Field>
              </motion.div>
            )}
          </AnimatePresence>
          {preview && (
            <div className="flex items-start gap-2 text-[13px] font-medium text-accent-ink">
              <Sparkles className="mt-0.5 size-4 shrink-0" />
              <span>{preview}</span>
            </div>
          )}
        </div>

        <Switch
          checked={Boolean(form.addToExpenses)}
          onChange={(v) => set('addToExpenses', v)}
          label="Añadir el aporte mensual a Gastos"
          description="Aparece cada mes como gasto fijo (categoría Ahorro). Al marcarlo pagado se aporta a esta meta y se descuenta de tu saldo."
        />

        <div className="flex flex-col gap-3">
          <Switch
            checked={Boolean(form.withInterest)}
            onChange={(v) => setForm((f) => ({ ...f, withInterest: v, interestFrequency: f.interestFrequency ?? 'annual' }))}
            label="Este ahorro genera intereses"
            description="Para cuentas remuneradas o depósitos con interés compuesto."
          />
          <AnimatePresence initial={false}>
            {form.withInterest && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-col gap-4 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Interés anual (TIN)" htmlFor="goal-rate" error={showErrors && errors.rate ? 'Indica el tipo' : undefined}>
                      <AmountInput id="goal-rate" suffix="%" value={form.interestRate} onValueChange={(v) => set('interestRate', v)} invalid={showErrors && errors.rate} />
                    </Field>
                    <Field label="Retención (opcional)" htmlFor="goal-tax">
                      <AmountInput id="goal-tax" suffix="%" value={form.interestTaxRate} onValueChange={(v) => set('interestTaxRate', v)} />
                    </Field>
                  </div>
                  <Field label="Abono de intereses">
                    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
                      {(Object.keys(FREQUENCY_LABELS) as InterestFrequency[]).map((f) => (
                        <Chip key={f} selected={(form.interestFrequency ?? 'annual') === f} onClick={() => set('interestFrequency', f)}>
                          {FREQUENCY_LABELS[f]}
                        </Chip>
                      ))}
                    </div>
                  </Field>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Field label={form.withInterest ? 'Fecha de apertura' : 'Fecha de inicio'} htmlFor="goal-start">
          <DateInput id="goal-start" value={form.startDate} onChange={(d) => set('startDate', d || new Date())} />
        </Field>
      </div>
    </Sheet>
  );
}
