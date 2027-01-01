import { useEffect, useMemo, useState } from 'react';
import { Check, Scale } from 'lucide-react';
import type { Account, Expense } from '../../db/config';
import { getAllAccounts } from '../../db/accountsService';
import { getExpensesByMonth } from '../../db';
import { hasBalance } from '../../db/accountBalances';
import { isUnrecorded, reconcileAccount } from '../../db/movementsService';
import { AmountInput, Button, Chip, Dot, Field, Money, Notice, Sheet } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { formatCurrency } from '../../utils/formatters';

// Cuadrar una cuenta con lo que dice el banco: la diferencia se apunta para que se vea lo que se escapa
export default function ReconcileSheet({ open, onClose, initialAccountId }: { open: boolean; onClose: () => void; initialAccountId?: number }) {
  const toast = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | undefined>();
  const [real, setReal] = useState<number | undefined>();
  const [monthExpenses, setMonthExpenses] = useState<Expense[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [acc, exps] = await Promise.all([getAllAccounts(), getExpensesByMonth(new Date())]);
    const tracked = acc.filter(hasBalance);
    setAccounts(tracked);
    setMonthExpenses(exps);
    return tracked;
  };

  useEffect(() => {
    if (!open) return;
    setReal(undefined);
    load()
      .then((tracked) => setAccountId(initialAccountId && tracked.some((a) => a.id === initialAccountId) ? initialAccountId : tracked[0]?.id))
      .catch((error) => console.error('Error loading accounts:', error));
  }, [open, initialAccountId]);

  const account = accounts.find((a) => a.id === accountId);
  const diff = account && real !== undefined ? Math.round((real - (account.balance ?? 0)) * 100) / 100 : null;
  const escaped = useMemo(() => monthExpenses.filter(isUnrecorded).reduce((s, e) => s + e.amount, 0), [monthExpenses]);

  const submit = async () => {
    if (!account || real === undefined) return;
    setBusy(true);
    try {
      const result = await reconcileAccount(account.id!, real);
      if (result.kind === 'none') toast.success(`${account.name} ya cuadraba`);
      else if (result.kind === 'expense') toast.success(`${account.name} cuadrada: ${formatCurrency(result.amount)} como gasto sin registrar`);
      else toast.success(`${account.name} cuadrada: +${formatCurrency(result.amount)} de ajuste`);
      setReal(undefined);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cuadrar la cuenta');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Cuadrar con el banco" description="Mete el saldo que ves en tu banco y apuntamos la diferencia">
      {accounts.length === 0 ? (
        <Notice tone="info">Para cuadrar necesitas cuentas con saldo. Ponles saldo en Ajustes → Saldo e ingresos.</Notice>
      ) : (
        <div className="flex flex-col gap-5 pt-1">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
            {accounts.map((a) => (
              <Chip
                key={a.id}
                selected={a.id === accountId}
                onClick={() => {
                  setAccountId(a.id);
                  setReal(undefined);
                }}
              >
                <Dot color={a.color} />
                {a.name}
              </Chip>
            ))}
          </div>

          {account && (
            <>
              <div className="flex items-center justify-between rounded-[20px] bg-card-2 px-4 py-3.5">
                <span className="text-[13.5px] font-medium text-fg-3">Saldo en la app</span>
                <Money value={account.balance ?? 0} className="text-[20px] font-bold" />
              </div>

              <Field label={`Saldo real de ${account.name}`} htmlFor="reconcile-real" hint="El que ves ahora en la app o la web del banco.">
                <AmountInput id="reconcile-real" value={real} onValueChange={setReal} suffix="€" />
              </Field>

              {diff !== null &&
                (diff === 0 ? (
                  <Notice tone="pos" icon={<Check />}>
                    <strong>Cuadra perfecto.</strong> No hay nada que apuntar.
                  </Notice>
                ) : diff < 0 ? (
                  <Notice tone="warn" icon={<Scale />}>
                    En el banco hay <strong>{formatCurrency(-diff)}</strong> menos. Se apuntará como <strong>gasto sin registrar</strong> de hoy, pagado con {account.name}.
                  </Notice>
                ) : (
                  <Notice tone="info" icon={<Scale />}>
                    En el banco hay <strong>{formatCurrency(diff)}</strong> más. Se apuntará como ingreso <strong>«Ajuste de saldo»</strong>.
                  </Notice>
                ))}

              <Button size="lg" block loading={busy} disabled={real === undefined} onClick={submit}>
                Cuadrar {account.name}
              </Button>
            </>
          )}

          {escaped > 0 && (
            <p className="text-center text-[13px] text-fg-3">
              Este mes se te han escapado <Money value={escaped} tone="warn" className="font-semibold" /> sin apuntar.
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}
