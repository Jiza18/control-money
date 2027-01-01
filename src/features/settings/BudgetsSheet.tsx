import { useCallback, useEffect, useState } from 'react';
import type { CategoryBudget } from '../../db/config';
import { deleteBudget, getAllBudgets, saveBudget } from '../../db/budgetServices';
import { allCategories } from '../../lib/categories';
import { CategoryIcon, InlineAmount, Sheet } from '../../ui';
import { useToast } from '../../contexts/ToastContext';

// Presupuesto mensual por categoría (vacío o 0 = sin presupuesto). Se guarda al salir del campo.
export default function BudgetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [budgets, setBudgets] = useState<Record<string, CategoryBudget>>({});

  const load = useCallback(async () => {
    try {
      const all = await getAllBudgets();
      setBudgets(Object.fromEntries(all.map((b) => [b.category, b])));
    } catch (error) {
      console.error('Error loading budgets:', error);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const handleSave = async (category: string, value: number | undefined) => {
    const amount = value || 0;
    try {
      if (amount === 0) {
        const existing = budgets[category];
        if (existing?.id !== undefined) {
          await deleteBudget(existing.id);
          toast.success(`Presupuesto de ${category} eliminado`);
        }
      } else {
        await saveBudget({ category, monthlyBudget: amount, updatedAt: new Date() });
        toast.success(`Presupuesto de ${category} guardado`);
      }
      await load();
      document.dispatchEvent(new Event('expenseAdded'));
    } catch (error) {
      console.error('Error saving budget:', error);
      toast.error('Error al guardar el presupuesto');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Presupuestos" description="Límite de gasto mensual por categoría. Déjalo vacío para no tener límite.">
      <div className="card mt-1 divide-y divide-line overflow-hidden">
        {allCategories().map((c) => (
          <div key={c} className="flex items-center gap-3 px-4 py-2.5">
            <CategoryIcon category={c} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{c}</span>
              <span className="block text-[12px] text-fg-3">{budgets[c]?.monthlyBudget ? 'Al mes' : 'Sin presupuesto'}</span>
            </span>
            <InlineAmount
              value={budgets[c]?.monthlyBudget || undefined}
              placeholder="—"
              ariaLabel={`Presupuesto de ${c}`}
              onCommit={(v) => handleSave(c, v)}
            />
          </div>
        ))}
      </div>
    </Sheet>
  );
}
