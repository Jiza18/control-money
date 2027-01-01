import { useEffect, useRef } from 'react';

// Eventos con los que la capa de datos avisa de cambios (ver src/db/accountBalances.ts y monthProjection.ts)
export const EXPENSES_CHANGED = 'expenseAdded'; // document
export const BALANCE_UPDATED = 'balanceUpdated'; // document
export const DB_TYPE_CHANGED = 'dbTypeChanged'; // window
export const SAVINGS_CHANGED = 'savingsGoalsChanged'; // window (solo interfaz)

export const notifyExpensesChanged = () => document.dispatchEvent(new Event(EXPENSES_CHANGED));
export const notifySavingsChanged = () => window.dispatchEvent(new CustomEvent(SAVINGS_CHANGED));

// Escucha varios eventos de window y/o document con un único manejador estable
export function useEvents(
  { window: winEvents = [], document: docEvents = [] }: { window?: string[]; document?: string[] },
  handler: () => void
) {
  const ref = useRef(handler);
  ref.current = handler;
  const winKey = winEvents.join('|');
  const docKey = docEvents.join('|');

  useEffect(() => {
    const fn = () => ref.current();
    const w = winKey ? winKey.split('|') : [];
    const d = docKey ? docKey.split('|') : [];
    w.forEach((e) => window.addEventListener(e, fn));
    d.forEach((e) => document.addEventListener(e, fn));
    return () => {
      w.forEach((e) => window.removeEventListener(e, fn));
      d.forEach((e) => document.removeEventListener(e, fn));
    };
  }, [winKey, docKey]);
}
