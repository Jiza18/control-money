import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ScanLine } from 'lucide-react';
import type { Expense, SavingsGoal } from '../../db/config';
import { getAIConfig } from '../../db/aiConfigService';
import { parseReceiptWithAI, resizeImage } from '../../services/aiReceiptParser';
import { notifyExpensesChanged, notifySavingsChanged } from '../../lib/events';
import { useToast } from '../../contexts/ToastContext';
import ExpenseFormSheet from '../expenses/ExpenseFormSheet';
import GoalFormSheet from '../savings/GoalFormSheet';
import QuickEntrySheet from './QuickEntrySheet';

type Prefill = Partial<Omit<Expense, 'id'>>;

interface Actions {
  openExpenseForm: (opts?: { expense?: Expense; prefill?: Prefill; month?: Date }) => void;
  // Debe llamarse directamente desde un clic: iOS Safari bloquea input.click() tras un await
  startScan: (month?: Date) => void;
  openGoalForm: (goal?: SavingsGoal) => void;
  openQuickAdd: () => void;
  // Mes que se está viendo en Gastos: los gastos nuevos se crean en ese mes
  setViewMonth: (month: Date | null) => void;
}

const ActionsContext = createContext<Actions | null>(null);

export function useActions() {
  const ctx = useContext(ActionsContext);
  if (!ctx) throw new Error('useActions debe usarse dentro de ActionsProvider');
  return ctx;
}

export function ActionsProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const viewMonth = useRef<Date | null>(null);
  const scanMonth = useRef<Date>(new Date());
  const fileInput = useRef<HTMLInputElement>(null);

  const [expenseForm, setExpenseForm] = useState<{ open: boolean; expense: Expense | null; prefill?: Prefill; month: Date }>({
    open: false,
    expense: null,
    month: new Date(),
  });
  const [goalForm, setGoalForm] = useState<{ open: boolean; goal: SavingsGoal | null }>({ open: false, goal: null });
  const [quickAdd, setQuickAdd] = useState(false);
  const [scanning, setScanning] = useState(false);

  const monthFor = (month?: Date) => month ?? viewMonth.current ?? new Date();

  const openExpenseForm = useCallback<Actions['openExpenseForm']>((opts = {}) => {
    setQuickAdd(false);
    setExpenseForm({ open: true, expense: opts.expense ?? null, prefill: opts.prefill, month: monthFor(opts.month) });
  }, []);

  const startScan = useCallback((month?: Date) => {
    setQuickAdd(false);
    scanMonth.current = monthFor(month);
    fileInput.current?.click();
  }, []);

  const openGoalForm = useCallback((goal?: SavingsGoal) => {
    setQuickAdd(false);
    setGoalForm({ open: true, goal: goal ?? null });
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setScanning(true);
    try {
      const config = await getAIConfig();
      if (!config?.apiKey) {
        throw new Error('Configura tu API key de Anthropic en Ajustes → Inteligencia artificial');
      }
      const { base64, mimeType } = await resizeImage(file);
      const parsed = await parseReceiptWithAI(base64, mimeType, config.apiKey);
      setExpenseForm({
        open: true,
        expense: null,
        month: scanMonth.current,
        prefill: {
          description: parsed.description,
          category: parsed.category,
          amount: parsed.amount ?? 0,
          date: parsed.date ? new Date(parsed.date) : scanMonth.current,
          frequency: 'one-time',
          isPaid: false,
        },
      });
      toast.success('Ticket analizado: revisa los datos y guarda');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al analizar el ticket');
    } finally {
      setScanning(false);
    }
  };

  const value = useMemo<Actions>(
    () => ({
      openExpenseForm,
      startScan,
      openGoalForm,
      openQuickAdd: () => setQuickAdd(true),
      setViewMonth: (m) => {
        viewMonth.current = m;
      },
    }),
    [openExpenseForm, startScan, openGoalForm]
  );

  return (
    <ActionsContext.Provider value={value}>
      {children}

      <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />

      <QuickEntrySheet
        open={quickAdd}
        onClose={() => setQuickAdd(false)}
        onDetailed={() => openExpenseForm()}
        onScan={() => startScan()}
        onGoal={() => openGoalForm()}
      />

      <ExpenseFormSheet
        open={expenseForm.open}
        onClose={() => setExpenseForm((s) => ({ ...s, open: false }))}
        onSaved={notifyExpensesChanged}
        expense={expenseForm.expense}
        selectedMonth={expenseForm.month}
        prefill={expenseForm.prefill}
      />

      <GoalFormSheet
        open={goalForm.open}
        goal={goalForm.goal}
        onClose={() => setGoalForm((s) => ({ ...s, open: false }))}
        onSaved={notifySavingsChanged}
      />

      <AnimatePresence>
        {scanning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-black/70 backdrop-blur-md"
            role="status"
            aria-live="polite"
          >
            <div className="relative flex size-28 items-center justify-center overflow-hidden rounded-[32px] bg-white/8 ring-1 ring-white/15">
              <ScanLine className="size-11 text-accent" />
              <motion.div
                className="absolute inset-x-3 h-0.5 rounded-full bg-accent shadow-[0_0_16px_4px_rgb(200_241_105/0.6)]"
                initial={{ top: '18%' }}
                animate={{ top: ['18%', '82%', '18%'] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
            <div className="text-center">
              <p className="text-[17px] font-semibold text-white">Analizando ticket…</p>
              <p className="mt-1 text-[13.5px] text-white/60">La IA está leyendo importe, comercio y fecha</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ActionsContext.Provider>
  );
}
