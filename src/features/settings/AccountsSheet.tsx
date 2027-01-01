import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { Account } from '../../db/config';
import { addAccount, deleteAccount, getAllAccounts } from '../../db/accountsService';
import { ACCOUNTS_CHANGED_EVENT, accountsTotal, hasAccountBalances, recalcTotalBalance, setAccountBalance } from '../../db/accountBalances';
import { parseAmount } from '../../utils/formatters';
import { ACCOUNT_COLORS } from '../../lib/categories';
import { DB_TYPE_CHANGED, useEvents } from '../../lib/events';
import { Button, Field, IconButton, InlineAmount, Money, Sheet, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

export default function AccountsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [initialBalance, setInitialBalance] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setAccounts(await getAllAccounts());
    } catch (error) {
      console.error('Error loading accounts:', error);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);
  // Las cuentas viven en la BD activa: recargar al cambiar entre local y nube
  useEvents({ window: [DB_TYPE_CHANGED, ACCOUNTS_CHANGED_EVENT] }, load);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Escribe un nombre para la cuenta');
      return;
    }
    if (accounts.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Ya existe una cuenta con ese nombre');
      return;
    }
    const balance = parseAmount(initialBalance);
    if (balance === null) {
      toast.error('El saldo no es un importe válido');
      return;
    }
    setSaving(true);
    try {
      await addAccount({ name: trimmed, color, createdAt: new Date(), balance });
      if (balance !== undefined) await recalcTotalBalance();
      setName('');
      setColor(ACCOUNT_COLORS[0]);
      setInitialBalance('');
      await load();
      toast.success('Cuenta creada');
    } catch (error) {
      console.error('Error saving account:', error);
      toast.error('Error al crear la cuenta');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteAccount(id);
      // Si llevaba saldo, el total de las cuentas cambia
      await recalcTotalBalance();
      await load();
      toast.success('Cuenta eliminada');
    } catch (error) {
      console.error('Error deleting account:', error);
      toast.error('Error al eliminar la cuenta');
    } finally {
      setConfirmId(null);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      title="Cuentas"
      description="Bancos, tarjetas o efectivo. Si indicas su saldo, tu saldo actual será la suma y cada pago se descontará de su cuenta."
    >
      <div className="flex flex-col gap-6 pt-1">
        {accounts.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-line-strong p-5 text-center text-[13.5px] text-fg-3">Aún no has creado ninguna cuenta.</div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="card divide-y divide-line overflow-hidden">
              <AnimatePresence initial={false}>
                {accounts.map((a) => (
                  <motion.div key={a.id} layout exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <span className="flex size-8 items-center justify-center rounded-[10px]" style={{ background: a.color }}>
                        <span className="text-[13px] font-bold text-white">{a.name.charAt(0).toUpperCase()}</span>
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{a.name}</span>
                      <InlineAmount value={a.balance} ariaLabel={`Saldo de ${a.name}`} placeholder="Sin saldo" onCommit={(v) => setAccountBalance(a.id!, v)} />
                      <IconButton label={`Eliminar cuenta ${a.name}`} variant="danger" size="sm" onClick={() => setConfirmId(confirmId === a.id ? null : a.id!)}>
                        <Trash2 />
                      </IconButton>
                    </div>
                    <AnimatePresence initial={false}>
                      {confirmId === a.id && (
                        <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                          <div className="flex items-center gap-2 bg-neg-soft px-4 py-2.5">
                            <span className="min-w-0 flex-1 text-[12.5px] text-fg-2">¿Eliminar «{a.name}»? Los gastos quedarán sin cuenta.</span>
                            <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                              No
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleDelete(a.id!)}>
                              Eliminar
                            </Button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {hasAccountBalances(accounts) && (
              <div className="flex items-center justify-between px-2 text-[14px]">
                <span className="font-medium text-fg-2">Total en cuentas</span>
                <Money value={accountsTotal(accounts)} animated className="text-[17px] font-bold" />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-4 rounded-[22px] bg-card-2/60 p-4">
          <h3 className="text-[15px] font-semibold">Nueva cuenta</h3>
          <Field label="Nombre" htmlFor="acc-name">
            <TextInput
              id="acc-name"
              placeholder="BBVA, Revolut, Efectivo…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              className="bg-card"
            />
          </Field>
          <Field label="Saldo actual (opcional)" htmlFor="acc-balance" hint="Lo que tienes ahora en esta cuenta. Puedes ponerlo más tarde.">
            <TextInput id="acc-balance" inputMode="decimal" placeholder="1.240,50" suffix="€" value={initialBalance} onChange={(e) => setInitialBalance(e.target.value)} className="bg-card" />
          </Field>
          <Field label="Color">
            <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Color de la cuenta">
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`Color ${c}`}
                  onClick={() => setColor(c)}
                  className={cn('flex size-9 items-center justify-center rounded-full transition-transform active:scale-90', color === c && 'ring-2 ring-fg ring-offset-2 ring-offset-card-2')}
                  style={{ background: c }}
                >
                  {color === c && <Check className="size-4 text-white" strokeWidth={3} />}
                </button>
              ))}
            </div>
          </Field>
          <Button block icon={<Plus />} loading={saving} onClick={handleAdd}>
            Añadir cuenta
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
