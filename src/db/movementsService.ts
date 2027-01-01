import { isSameMonth } from 'date-fns';
import type { AccountMovement, Expense } from './config';
import { getCurrentRepository } from './repositoryAdapter';
import { adjustAccountBalance, applyExpensePayment, applyToBalance, hasAccountBalances, hasBalance } from './accountBalances';

// Ingresos fuera de la nómina, traspasos entre cuentas y cuadre con el banco.
// Cada movimiento guarda a qué se aplicó para poder deshacerlo exactamente.

export const MOVEMENTS_CHANGED_EVENT = 'movementsChanged';

const round2 = (value: number) => Math.round(value * 100) / 100;

const notify = () => window.dispatchEvent(new CustomEvent(MOVEMENTS_CHANGED_EVENT));

export async function getMovements(): Promise<AccountMovement[]> {
  const repo = await getCurrentRepository();
  const all = await repo.movements.findAll();
  return all
    .map((m) => ({ ...m, date: new Date(m.date), createdAt: new Date(m.createdAt) }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function getMovementsByMonth(month: Date): Promise<AccountMovement[]> {
  return (await getMovements()).filter((m) => isSameMonth(m.date, month));
}

// Dinero que entra: va a la cuenta indicada o, sin saldos por cuenta, al saldo actual global
export async function addIncome(input: { amount: number; description: string; accountId?: number }): Promise<AccountMovement> {
  const amount = round2(input.amount);
  if (!(amount > 0)) throw new Error('El importe tiene que ser mayor que 0');
  const repo = await getCurrentRepository();
  const accounts = await repo.accounts.findAll();
  const target = accounts.find((a) => a.id === input.accountId);
  if (hasAccountBalances(accounts) && !hasBalance(target)) {
    throw new Error('Elige la cuenta que recibe el dinero');
  }

  const applied = await applyToBalance(amount, hasBalance(target) ? target.id : undefined);
  if (!applied) throw new Error('No se pudo sumar al saldo');
  const movement = await repo.movements.create({
    type: 'income',
    amount,
    date: new Date(),
    description: input.description.trim() || 'Ingreso',
    accountId: hasBalance(target) ? target.id : undefined,
    appliedToTotal: !hasBalance(target),
    createdAt: new Date(),
  });
  notify();
  return movement;
}

// Pasa dinero de una cuenta a otra. Las dos tienen que llevar saldo.
export async function addTransfer(input: { amount: number; fromAccountId: number; toAccountId: number; description?: string }): Promise<AccountMovement> {
  const amount = round2(input.amount);
  if (!(amount > 0)) throw new Error('El importe tiene que ser mayor que 0');
  if (input.fromAccountId === input.toAccountId) throw new Error('Elige dos cuentas distintas');
  const repo = await getCurrentRepository();
  const [from, to] = await Promise.all([repo.accounts.findById(input.fromAccountId), repo.accounts.findById(input.toAccountId)]);
  if (!hasBalance(from) || !hasBalance(to)) throw new Error('Las dos cuentas tienen que llevar saldo');

  await adjustAccountBalance(from.id!, -amount);
  await adjustAccountBalance(to.id!, amount);
  const movement = await repo.movements.create({
    type: 'transfer',
    amount,
    date: new Date(),
    description: input.description?.trim() || `${from.name} → ${to.name}`,
    accountId: from.id,
    toAccountId: to.id,
    createdAt: new Date(),
  });
  notify();
  return movement;
}

// Borra un movimiento devolviendo los saldos a como estaban
export async function deleteMovement(movement: AccountMovement): Promise<void> {
  if (movement.id == null) return;
  const repo = await getCurrentRepository();
  if (movement.type === 'income') {
    if (movement.appliedToTotal) await applyToBalance(-movement.amount);
    else if (movement.accountId != null) await adjustAccountBalance(movement.accountId, -movement.amount);
  } else {
    if (movement.toAccountId != null) await adjustAccountBalance(movement.toAccountId, -movement.amount);
    if (movement.accountId != null) await adjustAccountBalance(movement.accountId, movement.amount);
  }
  await repo.movements.delete(movement.id);
  notify();
}

// ---------- Cuadrar con el banco ----------

export const UNRECORDED_LABEL = 'Gasto sin registrar';
export const ADJUSTMENT_LABEL = 'Ajuste de saldo';

export const isUnrecorded = (e: Expense) => e.frequency === 'one-time' && e.description === UNRECORDED_LABEL;

export type ReconcileResult = { kind: 'none' } | { kind: 'expense'; amount: number } | { kind: 'income'; amount: number };

// Pone la cuenta al saldo real del banco. Si en el banco hay menos, la diferencia queda como
// «Gasto sin registrar» (pagado y descontado de la cuenta); si hay más, como ingreso «Ajuste de saldo».
export async function reconcileAccount(accountId: number, realBalance: number): Promise<ReconcileResult> {
  const repo = await getCurrentRepository();
  const account = await repo.accounts.findById(accountId);
  if (!hasBalance(account)) throw new Error('La cuenta no lleva saldo');
  const diff = round2(round2(realBalance) - account.balance);
  if (diff === 0) return { kind: 'none' };

  if (diff > 0) {
    await addIncome({ amount: diff, description: ADJUSTMENT_LABEL, accountId });
    return { kind: 'income', amount: diff };
  }

  const amount = -diff;
  const now = new Date();
  const created = await repo.expenses.create({
    amount,
    category: 'Otros',
    description: UNRECORDED_LABEL,
    date: now,
    frequency: 'one-time',
    isPaid: true,
    accountId,
    paymentHistory: [{ date: now, isPaid: true, amount }],
  });
  await applyExpensePayment(created, now, true);
  document.dispatchEvent(new Event('expenseAdded'));
  return { kind: 'expense', amount };
}
