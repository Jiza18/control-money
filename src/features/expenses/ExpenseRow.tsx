import { motion } from 'motion/react';
import { Repeat } from 'lucide-react';
import type { Account, Expense } from '../../db/config';
import { frequencyLabel } from '../../lib/categories';
import { shortDate } from '../../lib/dates';
import { CategoryIcon, Dot, Money, PayCheck } from '../../ui';
import { cn } from '../../lib/cn';

interface Props {
  expense: Expense;
  paid: boolean;
  account?: Account;
  onToggle: () => void;
  onOpen: () => void;
  onAmount?: () => void;
  showDate?: boolean;
}

// Fila de un gasto: check de pagado, icono de categoría, descripción, detalles e importe
export default function ExpenseRow({ expense, paid, account, onToggle, onOpen, onAmount, showDate = true }: Props) {
  const recurring = expense.frequency !== 'one-time';
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 500, damping: 42 }}
      className="group relative flex items-center gap-3.5 px-4 py-3"
    >
      <PayCheck paid={paid} onToggle={onToggle} label={`${expense.description} pagado`} />
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-label={`Ver ${expense.description}`}
      >
        <CategoryIcon category={expense.category} size={42} className={cn('transition-opacity', paid && 'opacity-55')} />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15px] font-semibold tracking-tight transition-colors', paid ? 'text-fg-3' : 'text-fg')}>
            {expense.description}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-fg-3">
            {account && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Dot color={account.color} className="size-1.5" />
                <span className="truncate">{account.name}</span>
              </span>
            )}
            {account && (recurring || showDate) && <span aria-hidden>·</span>}
            {recurring ? (
              <span className="inline-flex items-center gap-1">
                <Repeat className="size-3" />
                {frequencyLabel(expense.frequency)}
              </span>
            ) : (
              showDate && <span>{shortDate(expense.date)}</span>
            )}
          </span>
        </span>
      </button>
      {onAmount ? (
        <button
          type="button"
          onClick={onAmount}
          title="Editar importe"
          className="-mr-1.5 rounded-lg px-1.5 py-1 text-right transition-colors hover:bg-card-2"
        >
          <Money value={expense.amount} tone={paid ? 'muted' : 'default'} className="text-[15px] font-semibold" animated />
        </button>
      ) : (
        <Money value={expense.amount} tone={paid ? 'muted' : 'default'} className="text-[15px] font-semibold" animated />
      )}
    </motion.div>
  );
}
