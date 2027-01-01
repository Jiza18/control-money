import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight } from 'lucide-react';
import type { Account, AccountMovement } from '../../db/config';
import { deleteMovement, getMovementsByMonth, MOVEMENTS_CHANGED_EVENT } from '../../db/movementsService';
import { DB_TYPE_CHANGED, useEvents } from '../../lib/events';
import { shortDate } from '../../lib/dates';
import { Card, ConfirmSheet, Money, Section } from '../../ui';
import { useToast } from '../../contexts/ToastContext';

// Ingresos extra y traspasos del mes. Tocar uno permite deshacerlo (los saldos vuelven a como estaban).
export default function MovementsSection({ month, accounts }: { month: Date; accounts: Account[] }) {
  const toast = useToast();
  const [movements, setMovements] = useState<AccountMovement[]>([]);
  const [undo, setUndo] = useState<AccountMovement | null>(null);
  const key = `${month.getFullYear()}-${month.getMonth()}`;

  const load = useCallback(() => {
    getMovementsByMonth(month)
      .then(setMovements)
      .catch((error) => console.error('Error loading movements:', error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(load, [load]);
  useEvents({ window: [MOVEMENTS_CHANGED_EVENT, DB_TYPE_CHANGED] }, load);

  if (movements.length === 0) return null;
  const name = (id?: number) => accounts.find((a) => a.id === id)?.name;
  const income = movements.filter((m) => m.type === 'income').reduce((s, m) => s + m.amount, 0);

  return (
    <Section title="Ingresos y traspasos" subtitle={income > 0 ? <>Han entrado <Money value={income} tone="pos" className="font-semibold" /> aparte de la nómina</> : undefined}>
      <Card className="divide-y divide-line overflow-hidden">
        {movements.map((m) => (
          <button key={m.id} type="button" onClick={() => setUndo(m)} className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-card-2">
            <span
              className={
                m.type === 'income'
                  ? 'flex size-[42px] shrink-0 items-center justify-center rounded-2xl bg-pos-soft text-pos [&_svg]:size-5'
                  : 'flex size-[42px] shrink-0 items-center justify-center rounded-2xl bg-info-soft text-info [&_svg]:size-5'
              }
            >
              {m.type === 'income' ? <ArrowDownLeft /> : <ArrowLeftRight />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{m.description}</span>
              <span className="block truncate text-[12.5px] text-fg-3">
                {shortDate(m.date)}
                {m.type === 'income' ? (name(m.accountId) ? ` · ${name(m.accountId)}` : ' · Saldo') : ' · Traspaso'}
              </span>
            </span>
            <Money value={m.amount} signed={m.type === 'income'} tone={m.type === 'income' ? 'pos' : 'default'} className="shrink-0 text-[15px] font-semibold" />
          </button>
        ))}
      </Card>

      <ConfirmSheet
        open={undo !== null}
        title={undo?.type === 'income' ? 'Deshacer este ingreso' : 'Deshacer este traspaso'}
        description={
          undo?.type === 'income'
            ? 'Se quitará el ingreso y se restará de la cuenta en la que entró.'
            : 'El dinero vuelve a la cuenta de origen.'
        }
        confirmLabel="Deshacer"
        onCancel={() => setUndo(null)}
        onConfirm={async () => {
          if (!undo) return;
          try {
            await deleteMovement(undo);
            toast.success('Deshecho');
          } catch {
            toast.error('No se pudo deshacer');
          }
          setUndo(null);
        }}
      />
    </Section>
  );
}
