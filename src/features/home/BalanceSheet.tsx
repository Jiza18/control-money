import { useCallback, useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import type { Account, Balance } from '../../db/config';
import { getCurrentBalance, updateBalance } from '../../db';
import { getAllAccounts } from '../../db/accountsService';
import { ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT, hasAccountBalances, setAccountBalance } from '../../db/accountBalances';
import { BALANCE_UPDATED, DB_TYPE_CHANGED, useEvents } from '../../lib/events';
import { Dot, InlineAmount, Money, Notice, Sheet } from '../../ui';

// Saldo actual, saldo de cada cuenta e ingresos mensuales (lo que antes estaba en la barra lateral)
export default function BalanceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const load = useCallback(async () => {
    const [b, a] = await Promise.all([getCurrentBalance(), getAllAccounts()]);
    setBalance(b || { amount: 0, monthlyIncome: 0, date: new Date() });
    setAccounts(a);
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEvents({ window: [DB_TYPE_CHANGED, BALANCE_CHANGED_EVENT, ACCOUNTS_CHANGED_EVENT] }, () => open && load());

  const save = async (updates: Partial<Balance>) => {
    if (!balance) return;
    const saved = await updateBalance({ ...balance, ...updates, date: new Date() });
    setBalance(saved ?? { ...balance, ...updates });
    document.dispatchEvent(new CustomEvent(BALANCE_UPDATED));
  };

  const byAccount = hasAccountBalances(accounts);

  return (
    <Sheet open={open} onClose={onClose} title="Saldo e ingresos" description="Lo que tienes hoy y lo que cobras cada mes">
      <div className="flex flex-col gap-6 pt-1">
        <div className="rounded-[22px] bg-card-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-fg-3">Saldo actual</div>
              {byAccount ? (
                <Money value={balance?.amount ?? 0} className="mt-0.5 block text-[28px] font-bold" splitDecimals animated />
              ) : null}
              {byAccount && <div className="mt-0.5 text-[12.5px] text-fg-3">Suma de tus cuentas</div>}
            </div>
            {!byAccount && (
              <InlineAmount
                id="currentBalance"
                ariaLabel="Saldo actual"
                value={balance?.amount}
                placeholder="0"
                onCommit={(v) => save({ amount: v ?? 0 })}
                className="w-40"
              />
            )}
          </div>
        </div>

        {accounts.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="px-1 text-[13px] font-semibold text-fg-2">{byAccount ? 'Cuentas' : 'Saldo por cuenta'}</h3>
            <div className="card divide-y divide-line overflow-hidden">
              {accounts.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Dot color={a.color} className="size-2.5" />
                  <label htmlFor={`account-balance-${a.id}`} className="min-w-0 flex-1 truncate text-[15px] font-medium">
                    {a.name}
                  </label>
                  <InlineAmount
                    id={`account-balance-${a.id}`}
                    ariaLabel={`Saldo de ${a.name}`}
                    value={a.balance}
                    placeholder="Sin saldo"
                    onCommit={(v) => setAccountBalance(a.id!, v)}
                  />
                </div>
              ))}
            </div>
            {!byAccount && (
              <Notice tone="info" icon={<Info />}>
                Si pones el saldo de tus cuentas, el saldo actual será su suma y cada pago se descontará de su cuenta.
              </Notice>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="px-1 text-[13px] font-semibold text-fg-2">Ingresos</h3>
          <div className="card flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <label htmlFor="monthlyIncome" className="block text-[15px] font-medium">
                Ingresos mensuales
              </label>
              <div className="text-[12.5px] text-fg-3">Tu nómina habitual, para las previsiones</div>
            </div>
            <InlineAmount
              id="monthlyIncome"
              ariaLabel="Ingresos mensuales"
              value={balance?.monthlyIncome}
              placeholder="0"
              onCommit={(v) => save({ monthlyIncome: v ?? 0 })}
            />
          </div>
        </div>
      </div>
    </Sheet>
  );
}
