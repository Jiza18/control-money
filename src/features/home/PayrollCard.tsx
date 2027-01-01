import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Banknote, CircleCheck, Undo2 } from 'lucide-react';
import type { Account, MonthPlan } from '../../db/config';
import { getAllAccounts } from '../../db/accountsService';
import { getCurrentBalance } from '../../db';
import { ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT, hasBalance } from '../../db/accountBalances';
import { MONTH_PLAN_CHANGED_EVENT, applyPayroll, dismissPayroll, getMonthPlan, undoPayroll } from '../../db/monthProjection';
import { formatCurrency } from '../../utils/formatters';
import { DB_TYPE_CHANGED, useEvents } from '../../lib/events';
import { monthName } from '../../lib/dates';
import { AmountInput, Button, Chip, Dot, Field, Money, Sheet } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

const REST_ACCOUNT_KEY = 'lastPayrollRestAccountId';

// «¿Ha llegado la nómina?» en el mes en curso: pasa a los saldos reales la nómina y el reparto
export default function PayrollCard({ month }: { month: Date }) {
  const toast = useToast();
  const name = monthName(month);

  const [plan, setPlan] = useState<MonthPlan | undefined | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [defaultIncome, setDefaultIncome] = useState(0);
  const [totalBalance, setTotalBalance] = useState(0);
  const [open, setOpen] = useState(false);
  const [income, setIncome] = useState<number | undefined>(undefined);
  const [shares, setShares] = useState<Record<number, number | undefined>>({});
  const [restAccountId, setRestAccountId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [p, all, balance] = await Promise.all([getMonthPlan(month), getAllAccounts(), getCurrentBalance()]);
    setPlan(p);
    setAccounts(all.filter(hasBalance));
    setDefaultIncome(balance?.monthlyIncome ?? 0);
    setTotalBalance(balance?.amount ?? 0);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);
  useEvents({ window: [MONTH_PLAN_CHANGED_EVENT, ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT, DB_TYPE_CHANGED] }, load);

  if (plan === null) return null;

  const applied = Boolean(plan?.appliedAt);
  const appliedAmounts = (plan?.applied ?? []).reduce((s, a) => s + a.amount, 0) + (plan?.appliedToTotal ?? 0);
  // «Ya está en mis saldos» (aplicada sin importes): la tarjeta no vuelve a salir
  if (applied && appliedAmounts === 0) return null;

  const openSheet = () => {
    setIncome(plan?.income ?? defaultIncome);
    setShares(Object.fromEntries((plan?.distribution ?? []).map((d) => [d.accountId, d.amount])));
    let last: number | null = null;
    try {
      last = Number(localStorage.getItem(REST_ACCOUNT_KEY)) || null;
    } catch {
      last = null;
    }
    setRestAccountId(accounts.some((a) => a.id === last) ? (last as number) : '');
    setOpen(true);
  };

  const byAccount = accounts.length > 0;
  const incomeValue = income ?? 0;
  const distributed = accounts.reduce((s, a) => s + (shares[a.id!] ?? 0), 0);
  const rest = Math.round((incomeValue - distributed) * 100) / 100;
  const overDistributed = rest < -0.005;
  const addedTo = (accountId: number) => (shares[accountId] ?? 0) + (restAccountId === accountId && rest > 0 ? rest : 0);

  const handleApply = async () => {
    if (overDistributed || incomeValue <= 0) return;
    setSaving(true);
    try {
      await applyPayroll(month, {
        income: incomeValue,
        distribution: accounts.map((a) => ({ accountId: a.id!, amount: shares[a.id!] ?? 0 })),
        restAccountId: restAccountId === '' ? undefined : restAccountId,
      });
      try {
        if (restAccountId !== '') localStorage.setItem(REST_ACCOUNT_KEY, String(restAccountId));
      } catch {
        // Preferencia de comodidad: si no se puede guardar, no pasa nada
      }
      toast.success(`Nómina de ${name} aplicada a tus saldos`);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo aplicar la nómina');
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    await undoPayroll(month);
    toast.success(`Nómina de ${name} deshecha`);
  };

  const handleDismiss = async () => {
    await dismissPayroll(month);
    toast.info('Perfecto: no se ha cambiado ningún saldo');
  };

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {applied ? (
          <motion.div
            key="applied"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-3 rounded-[20px] bg-pos-soft px-4 py-3"
          >
            <CircleCheck className="size-5 shrink-0 text-pos" />
            <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-fg-2">
              Nómina de {name} aplicada: <strong className="text-fg">{formatCurrency(appliedAmounts)}</strong> sumados a tus saldos
            </p>
            <Button size="sm" variant="ghost" icon={<Undo2 />} onClick={handleUndo}>
              Deshacer
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="ask"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="relative overflow-hidden rounded-[24px] border border-line bg-card p-4 shadow-card"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full opacity-70 blur-3xl"
              style={{ background: 'var(--accent-soft)' }}
            />
            <div className="relative flex items-start gap-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-fg">
                <Banknote className="size-[22px]" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15.5px] font-semibold tracking-tight">¿Ha llegado la nómina de {name}?</h3>
                <p className="mt-0.5 text-[13px] leading-snug text-fg-3">
                  {byAccount ? 'Aplica el reparto y el saldo de cada cuenta se actualiza solo.' : 'Súmala a tu saldo actual con un toque.'}
                </p>
              </div>
            </div>
            <div className="relative mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={handleDismiss}>
                Ya está en mis saldos
              </Button>
              <Button onClick={openSheet}>Aplicar nómina</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Nómina de ${name}`}
        description={byAccount ? 'Lo que has cobrado y cómo lo repartes' : 'Lo que has cobrado este mes'}
        footer={
          <Button size="lg" block loading={saving} disabled={overDistributed || incomeValue <= 0} onClick={handleApply}>
            Aplicar {incomeValue > 0 ? formatCurrency(incomeValue) : ''}
          </Button>
        }
      >
        <div className="flex flex-col gap-5 pt-1">
          <Field
            label="Nómina cobrada"
            htmlFor="payroll-income"
            hint={plan?.income !== undefined ? 'La que planificaste; cámbiala si has cobrado otra cifra' : 'Tus ingresos habituales; cámbiala por lo que has cobrado'}
          >
            <AmountInput id="payroll-income" value={income} onValueChange={setIncome} className="h-14 text-[22px]" />
          </Field>

          {byAccount ? (
            <>
              <div className="flex flex-col gap-2">
                <h4 className="px-1 text-[13px] font-medium text-fg-2">Reparto</h4>
                <div className="card divide-y divide-line overflow-hidden">
                  {accounts.map((a) => (
                    <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Dot color={a.color} className="size-2.5" />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{a.name}</span>
                      <div className="w-36">
                        <AmountInput
                          aria-label={`Reparto a ${a.name}`}
                          placeholder="0"
                          value={shares[a.id!]}
                          onValueChange={(value) => setShares((prev) => ({ ...prev, [a.id!]: value }))}
                          className="h-10 rounded-xl text-right"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={cn('flex flex-col gap-3 rounded-[20px] p-4', overDistributed ? 'bg-neg-soft' : 'bg-card-2')}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className={cn('text-[14px] font-medium', overDistributed ? 'text-neg' : 'text-fg-2')}>
                    {overDistributed ? 'Repartes más de lo que has cobrado' : 'Sin repartir'}
                  </span>
                  <Money value={rest} tone={overDistributed ? 'neg' : 'default'} className="text-[16px] font-semibold" />
                </div>
                {!overDistributed && rest > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-[12.5px] font-medium text-fg-3">El resto queda en</span>
                    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
                      <Chip selected={restAccountId === ''} onClick={() => setRestAccountId('')}>
                        Ninguna
                      </Chip>
                      {accounts.map((a) => (
                        <Chip key={a.id} selected={restAccountId === a.id} onClick={() => setRestAccountId(a.id!)}>
                          <Dot color={a.color} />
                          {a.name}
                        </Chip>
                      ))}
                    </div>
                    {restAccountId === '' && <span className="text-[12px] text-fg-3">No se sumará a ninguna cuenta</span>}
                  </div>
                )}
              </div>

              {accounts.some((a) => addedTo(a.id!) > 0) && (
                <div className="flex flex-col gap-2">
                  <h4 className="px-1 text-[13px] font-medium text-fg-2">Así quedarán tus cuentas</h4>
                  <div className="flex flex-col gap-2">
                    {accounts
                      .filter((a) => addedTo(a.id!) > 0)
                      .map((a) => (
                        <div key={a.id} className="flex items-center justify-between gap-2 text-[14px]">
                          <span className="flex min-w-0 items-center gap-2 truncate text-fg-2">
                            <Dot color={a.color} />
                            {a.name}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Money value={a.balance!} tone="muted" className="font-medium" />
                            <ArrowRight className="size-3.5 text-fg-3" />
                            <Money value={a.balance! + addedTo(a.id!)} className="font-semibold" />
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-[20px] bg-card-2 p-4 text-[14px]">
              <span className="text-fg-2">Saldo actual</span>
              <span className="flex items-center gap-1.5">
                <Money value={totalBalance} tone="muted" className="font-medium" />
                <ArrowRight className="size-3.5 text-fg-3" />
                <Money value={totalBalance + incomeValue} className="font-semibold" />
              </span>
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}
