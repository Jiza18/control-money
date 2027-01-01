import { useCallback, useEffect, useState } from 'react';
import { subMonths } from 'date-fns';
import { CalendarClock, Info, Sparkles } from 'lucide-react';
import {
  MONTH_PLAN_CHANGED_EVENT,
  type MonthForecast as Forecast,
  getMonthForecasts,
  saveMonthPlan,
  suggestDistribution,
} from '../../db/monthProjection';
import { ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT } from '../../db/accountBalances';
import { DB_TYPE_CHANGED, useEvents } from '../../lib/events';
import { monthName } from '../../lib/dates';
import { Button, Card, Dot, InlineAmount, Money, Notice, Row, Section, Skeleton } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

interface Props {
  month: Date;
  // Cambia cuando cambian los gastos del mes (alta, edición, pago...) para recalcular
  refreshKey: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Previsión de un mes futuro: nómina y reparto por cuenta, y lo que quedará a fin de mes
export default function MonthForecast({ month, refreshKey }: Props) {
  const toast = useToast();
  const [forecast, setForecast] = useState<Forecast | null>(null);

  const load = useCallback(async () => {
    try {
      const all = await getMonthForecasts(month);
      setForecast(all[all.length - 1] ?? null);
    } catch (error) {
      console.error('Error calculando la previsión:', error);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);
  useEvents({ window: [MONTH_PLAN_CHANGED_EVENT, ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT, DB_TYPE_CHANGED] }, load);

  if (!forecast) return <Skeleton className="h-[260px] rounded-[28px]" />;

  const name = monthName(month);
  const prevName = monthName(subMonths(month, 1));
  const hasAccounts = forecast.accounts.length > 0;

  const setShare = (accountId: number, amount: number | undefined) => {
    const others = forecast.accounts
      .filter((a) => a.accountId !== accountId && a.distributed > 0)
      .map((a) => ({ accountId: a.accountId, amount: a.distributed }));
    const distribution = amount ? [...others, { accountId, amount }] : others;
    return saveMonthPlan(month, { distribution });
  };

  const handleSuggest = async () => {
    const suggestion = suggestDistribution(forecast).filter((s) => s.amount > 0);
    if (suggestion.length === 0) {
      // No se toca el reparto que hubiera: solo se informa
      toast.info(`Tus cuentas ya cubren los gastos de ${name} con lo que les queda de ${prevName}`);
      return;
    }
    await saveMonthPlan(month, { distribution: suggestion });
    toast.success(`Reparto ajustado a lo que necesita cada cuenta en ${name}`);
  };

  return (
    <div className="flex flex-col gap-6">
      <Notice tone="info" icon={<CalendarClock />}>
        <strong>Previsión.</strong> {cap(name)} aún no ha empezado: partimos de lo que te quedará al acabar {prevName} y le sumamos la nómina del día 1.
      </Notice>

      {/* Resultado del mes previsto */}
      <div className="relative overflow-hidden rounded-[28px] bg-hero p-5 text-hero-fg shadow-float ring-1 ring-white/[0.06]">
        <div aria-hidden className="pointer-events-none absolute -top-20 -right-12 size-60 rounded-full bg-[#60A5FA] opacity-[0.16] blur-3xl" />
        <div className="relative">
          <div className="text-[13.5px] font-medium text-white/60">Te quedará a fin de {name}</div>
          <Money value={forecast.end} animated splitDecimals tone="inherit" className={cn('mt-1.5 block text-[44px] leading-none font-bold tracking-[-0.045em]', forecast.end < 0 && 'text-[#FCA5A5]')} />
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[
              { label: 'Empiezas', value: forecast.start, hint: 'Con nómina' },
              { label: 'Nómina', value: forecast.income, hint: forecast.incomeIsEstimate ? 'Estimada' : `La de ${name}`, color: 'text-[#BBF7D0]' },
              { label: 'Gastos', value: forecast.expenses, hint: 'Pendientes', color: 'text-[#FCD34D]' },
            ].map((s) => (
              <div key={s.label} className="min-w-0 rounded-2xl bg-white/[0.06] p-3">
                <div className="text-[11.5px] font-medium text-white/50">{s.label}</div>
                <Money value={s.value} tone="inherit" className={cn('mt-0.5 block truncate text-[15px] font-semibold', s.color)} />
                <div className="mt-0.5 truncate text-[10.5px] text-white/40">{s.hint}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Nómina y reparto */}
      <Section title={`Nómina y reparto de ${name}`} subtitle={hasAccounts ? 'Cuánto cobras y cuánto pasas a cada cuenta' : 'Cuánto vas a cobrar este mes'}>
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <label htmlFor="forecast-income" className="block text-[15px] font-semibold">
                Nómina de {name}
              </label>
              <div className="text-[12.5px] text-fg-3">{forecast.incomeIsEstimate ? 'Estimada · cámbiala cuando sepas las guardias' : 'Guardada para este mes'}</div>
            </div>
            <InlineAmount
              id="forecast-income"
              value={forecast.incomeIsEstimate ? undefined : forecast.income}
              placeholder={String(forecast.income).replace('.', ',')}
              onCommit={(value) => saveMonthPlan(month, { income: value ?? null })}
              ariaLabel={`Nómina de ${name}`}
              className="w-36"
            />
          </div>

          {hasAccounts ? (
            <>
              <div className="divide-y divide-line border-t border-line">
                {forecast.accounts.map((a) => (
                  <div key={a.accountId} className="flex items-center gap-3 px-4 py-2.5">
                    <Dot color={a.color} className="size-2.5" />
                    <label htmlFor={`forecast-share-${a.accountId}`} className="min-w-0 flex-1 truncate text-[14.5px] font-medium text-fg-2">
                      {a.name}
                    </label>
                    <InlineAmount
                      id={`forecast-share-${a.accountId}`}
                      value={a.distributed || undefined}
                      placeholder="0"
                      onCommit={(value) => setShare(a.accountId, value)}
                      ariaLabel={`Reparto a ${a.name}`}
                    />
                  </div>
                ))}
              </div>
              <div className={cn('flex items-center justify-between gap-2 border-t border-line px-4 py-3', forecast.unassigned < 0 ? 'bg-neg-soft' : 'bg-card-2/60')}>
                <span className={cn('text-[14px] font-medium', forecast.unassigned < 0 ? 'text-neg' : 'text-fg-2')}>
                  {forecast.unassigned < 0 ? 'Repartes más de lo que cobras' : 'Sin repartir'}
                </span>
                <Money value={forecast.unassigned} tone={forecast.unassigned < 0 ? 'neg' : 'default'} className="text-[15px] font-bold" />
              </div>
              <div className="border-t border-line p-3">
                <Button variant="secondary" block icon={<Sparkles />} onClick={handleSuggest}>
                  Repartir para cubrir gastos
                </Button>
              </div>
            </>
          ) : (
            <div className="border-t border-line p-4">
              <Notice tone="info" icon={<Info />}>
                Pon el saldo de tus cuentas (Inicio → Saldo) para repartir la nómina y ver la previsión de cada una.
              </Notice>
            </div>
          )}
        </Card>
      </Section>

      {/* Previsión por cuenta */}
      {hasAccounts && (
        <Section title="Previsión por cuenta" subtitle={`Lo que le quedará a cada cuenta al acabar ${name}`}>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {forecast.accounts.map((a) => (
              <Card key={a.accountId} className="flex flex-col gap-1.5 p-4">
                <div className="mb-1 flex items-center gap-2 text-[14px] font-semibold">
                  <Dot color={a.color} />
                  <span className="truncate">{a.name}</span>
                </div>
                <Row label={`De ${prevName}`}>
                  <Money value={a.carry} tone={a.carry < 0 ? 'neg' : 'default'} />
                </Row>
                <Row label="Reparto">
                  <span className={a.distributed > 0 ? 'text-pos' : 'text-fg-3'}>
                    + <Money value={a.distributed} tone="inherit" />
                  </span>
                </Row>
                <Row label="Gastos">
                  <span className={a.expenses > 0 ? 'text-warn' : 'text-fg-3'}>
                    − <Money value={a.expenses} tone="inherit" />
                  </span>
                </Row>
                <Row label={a.end < 0 ? 'Te faltan' : 'Te quedará'} strong>
                  <Money value={Math.abs(a.end)} tone={a.end < 0 ? 'neg' : 'pos'} className="font-bold" />
                </Row>
              </Card>
            ))}
            {forecast.otherExpenses > 0 && (
              <div className="flex flex-col gap-1.5 rounded-[24px] border border-dashed border-line-strong p-4">
                <div className="mb-1 flex items-center gap-2 text-[14px] font-semibold">
                  <Dot color="#8D8D95" /> Sin cuenta
                </div>
                <Row label="Gastos">
                  <span className="text-warn">
                    − <Money value={forecast.otherExpenses} tone="inherit" />
                  </span>
                </Row>
                <p className="mt-1 text-[12px] leading-snug text-fg-3">Restan del total. Asígnales una cuenta para verlos en ella.</p>
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
