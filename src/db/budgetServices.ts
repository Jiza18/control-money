import { CategoryBudget } from './config';
import { getCurrentRepository } from './repositoryAdapter';

// Los presupuestos van en la base de datos activa (local o Turso) y entran en la sincronización

export async function getAllBudgets(): Promise<CategoryBudget[]> {
  const repo = await getCurrentRepository();
  return repo.budgets.findAll();
}

export async function getBudgetByCategory(category: string): Promise<CategoryBudget | undefined> {
  const repo = await getCurrentRepository();
  return repo.budgets.findByCategory(category);
}

export async function saveBudget(budget: Omit<CategoryBudget, 'id'>): Promise<void> {
  const repo = await getCurrentRepository();
  const existing = await repo.budgets.findByCategory(budget.category);
  if (existing?.id !== undefined) {
    await repo.budgets.update({ ...budget, id: existing.id });
  } else {
    await repo.budgets.create(budget);
  }
}

export async function deleteBudget(id: number): Promise<void> {
  const repo = await getCurrentRepository();
  await repo.budgets.delete(id);
}
