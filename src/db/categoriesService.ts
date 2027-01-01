import type { CustomCategory } from './config';
import { getCurrentRepository } from './repositoryAdapter';
import { CATEGORIES } from '../lib/categories';

// Categorías propias. Al renombrar o borrar una, los gastos y el presupuesto que la usan se actualizan.

export const CATEGORIES_CHANGED_EVENT = 'categoriesChanged';

const notify = () => {
  window.dispatchEvent(new CustomEvent(CATEGORIES_CHANGED_EVENT));
  document.dispatchEvent(new Event('expenseAdded'));
};

export async function getCustomCategories(): Promise<CustomCategory[]> {
  const repo = await getCurrentRepository();
  const all = await repo.categories.findAll();
  return all.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

async function checkName(name: string, exceptId?: number) {
  const clean = name.trim();
  if (!clean) throw new Error('Ponle un nombre');
  if (clean.length > 24) throw new Error('Nombre demasiado largo (máximo 24)');
  const lower = clean.toLocaleLowerCase('es');
  if (CATEGORIES.some((c) => c.toLocaleLowerCase('es') === lower) || lower === 'ocio') throw new Error('Ya hay una categoría con ese nombre');
  const existing = await getCustomCategories();
  if (existing.some((c) => c.id !== exceptId && c.name.toLocaleLowerCase('es') === lower)) {
    throw new Error('Ya hay una categoría con ese nombre');
  }
  return clean;
}

export async function createCategory(input: { name: string; icon: string; color: string }): Promise<CustomCategory> {
  const name = await checkName(input.name);
  const repo = await getCurrentRepository();
  const created = await repo.categories.create({ name, icon: input.icon, color: input.color, createdAt: new Date() });
  notify();
  return created;
}

// Cambia el nombre de la categoría en todos los gastos y en su presupuesto
async function moveCategory(from: string, to: string) {
  const repo = await getCurrentRepository();
  const expenses = await repo.expenses.findAll();
  for (const e of expenses) {
    if (e.category === from) await repo.expenses.update({ ...e, category: to });
  }
  const budget = await repo.budgets.findByCategory(from);
  if (budget?.id != null) {
    const target = await repo.budgets.findByCategory(to);
    if (target || to === 'Otros') await repo.budgets.delete(budget.id);
    else await repo.budgets.update({ ...budget, category: to, updatedAt: new Date() });
  }
}

export async function updateCategory(category: CustomCategory): Promise<void> {
  if (category.id == null) return;
  const repo = await getCurrentRepository();
  const current = await repo.categories.findById(category.id);
  if (!current) return;
  const name = await checkName(category.name, category.id);
  await repo.categories.update({ ...current, name, icon: category.icon, color: category.color });
  if (name !== current.name) await moveCategory(current.name, name);
  notify();
}

export async function countExpensesIn(name: string): Promise<number> {
  const repo = await getCurrentRepository();
  return (await repo.expenses.findAll()).filter((e) => e.category === name).length;
}

// Borra la categoría; sus gastos pasan a «Otros» y su presupuesto se quita
export async function deleteCategory(category: CustomCategory): Promise<void> {
  if (category.id == null) return;
  const repo = await getCurrentRepository();
  await moveCategory(category.name, 'Otros');
  await repo.categories.delete(category.id);
  notify();
}
