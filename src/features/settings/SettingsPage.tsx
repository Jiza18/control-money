import { useEffect, useState } from 'react';
import { Bell, Bot, CreditCard, Shapes, Database, EyeOff, HardDriveDownload, Moon, Sun, SunMoon, Target, Wallet } from 'lucide-react';
import { getCurrentBalance } from '../../db';
import { getAllAccounts } from '../../db/accountsService';
import { getAllBudgets } from '../../db/budgetServices';
import { getAIConfig } from '../../db/aiConfigService';
import { ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT } from '../../db/accountBalances';
import { BALANCE_UPDATED, DB_TYPE_CHANGED, EXPENSES_CHANGED, useEvents } from '../../lib/events';
import { useThemeMode, type ThemePreference } from '../../lib/theme';
import { usePrivacy } from '../../contexts/PrivacyContext';
import { ListGroup, ListRow, Money, PageHeader, Segmented, Switch } from '../../ui';
import BalanceSheet from '../home/BalanceSheet';
import LogoMark from '../shell/LogoMark';
import DatabaseStatus from './DatabaseStatus';
import AccountsSheet from './AccountsSheet';
import BudgetsSheet from './BudgetsSheet';
import CategoriesSheet from './CategoriesSheet';
import { useCustomCategories } from '../categories/CategoriesProvider';
import { AISheet, NotificationsSheet } from './AssistantsSheets';
import { BackupSheet, DatabaseSheet } from './DataSheets';

type SheetKey = 'balance' | 'accounts' | 'budgets' | 'categories' | 'notifications' | 'ai' | 'database' | 'backup';

interface Overview {
  balance: number | null;
  income: number | null;
  accounts: number;
  budgets: number;
  aiReady: boolean;
}

export default function SettingsPage() {
  const { preference, setPreference } = useThemeMode();
  const { privacyMode, togglePrivacy } = usePrivacy();
  const [open, setOpen] = useState<SheetKey | null>(null);
  const customCategories = useCustomCategories();
  const [overview, setOverview] = useState<Overview>({ balance: null, income: null, accounts: 0, budgets: 0, aiReady: false });
  const notifications = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';

  const load = async () => {
    try {
      const [balance, accounts, budgets, ai] = await Promise.all([getCurrentBalance(), getAllAccounts(), getAllBudgets(), getAIConfig()]);
      setOverview({
        balance: balance?.amount ?? null,
        income: balance?.monthlyIncome ?? null,
        accounts: accounts.length,
        budgets: budgets.filter((b) => b.monthlyBudget > 0).length,
        aiReady: Boolean(ai?.apiKey),
      });
    } catch (error) {
      console.error('Error cargando ajustes:', error);
    }
  };

  useEffect(() => {
    load();
  }, [open]);
  useEvents({ window: [DB_TYPE_CHANGED, ACCOUNTS_CHANGED_EVENT, BALANCE_CHANGED_EVENT], document: [BALANCE_UPDATED, EXPENSES_CHANGED] }, load);

  const close = () => setOpen(null);

  return (
    <div>
      <PageHeader title="Ajustes" />

      <div className="flex flex-col gap-7">
        <ListGroup title="Apariencia">
          <div className="flex flex-col gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#6366F1] text-white [&_svg]:size-[18px]">
                {preference === 'dark' ? <Moon /> : preference === 'light' ? <Sun /> : <SunMoon />}
              </span>
              <span className="text-[15px] font-medium">Tema</span>
            </div>
            <Segmented<ThemePreference>
              ariaLabel="Tema"
              size="sm"
              value={preference}
              onChange={setPreference}
              options={[
                { value: 'light', label: 'Claro' },
                { value: 'dark', label: 'Oscuro' },
                { value: 'system', label: 'Sistema' },
              ]}
            />
          </div>
          <div className="flex items-center gap-3.5 px-4 py-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#64748B] text-white [&_svg]:size-[18px]">
              <EyeOff />
            </span>
            <div className="min-w-0 flex-1">
              <Switch checked={privacyMode} onChange={togglePrivacy} label="Ocultar importes" description="Para abrir la app en público sin enseñar cifras." />
            </div>
          </div>
        </ListGroup>

        <ListGroup title="Dinero">
          <ListRow
            icon={<Wallet />}
            iconBg="#16A34A"
            title="Saldo e ingresos"
            subtitle={overview.income ? <>Ingresos <Money value={overview.income} tone="inherit" />/mes</> : 'Saldo actual e ingresos'}
            value={overview.balance !== null ? <Money value={overview.balance} tone="muted" className="font-semibold" /> : undefined}
            onClick={() => setOpen('balance')}
          />
          <ListRow
            icon={<CreditCard />}
            iconBg="#2563EB"
            title="Cuentas"
            subtitle="Bancos, tarjetas y su saldo"
            value={overview.accounts > 0 ? overview.accounts : undefined}
            onClick={() => setOpen('accounts')}
          />
          <ListRow
            icon={<Target />}
            iconBg="#EA580C"
            title="Presupuestos"
            subtitle="Límite mensual por categoría"
            value={overview.budgets > 0 ? `${overview.budgets} activos` : undefined}
            onClick={() => setOpen('budgets')}
          />
          <ListRow
            icon={<Shapes />}
            iconBg="#DB2777"
            title="Categorías"
            subtitle="Crea las tuyas con icono y color"
            value={customCategories.length > 0 ? `${customCategories.length} propias` : undefined}
            onClick={() => setOpen('categories')}
          />
        </ListGroup>

        <ListGroup title="Asistentes">
          <ListRow
            icon={<Bell />}
            iconBg="#DC2626"
            title="Recordatorios de pagos"
            subtitle="Avisos de pagos en los próximos 7 días"
            value={notifications === 'granted' ? 'Activos' : notifications === 'denied' ? 'Bloqueados' : undefined}
            onClick={() => setOpen('notifications')}
          />
          <ListRow
            icon={<Bot />}
            iconBg="#C2410C"
            title="Inteligencia artificial"
            subtitle={overview.aiReady ? 'Escanear tickets con Claude' : 'Sin configurar · escanear tickets'}
            value={overview.aiReady ? 'Lista' : undefined}
            onClick={() => setOpen('ai')}
          />
        </ListGroup>

        <ListGroup title="Datos" footer="Tus datos se guardan en este navegador o en tu base de datos de Turso. Haz copias de seguridad de vez en cuando.">
          <div className="px-4 py-3">
            <DatabaseStatus />
          </div>
          <ListRow icon={<Database />} iconBg="#0891B2" title="Almacenamiento" subtitle="Local o nube, y sincronizar ambas" onClick={() => setOpen('database')} />
          <ListRow icon={<HardDriveDownload />} iconBg="#475569" title="Copia de seguridad" subtitle="Exportar, importar y zona de peligro" onClick={() => setOpen('backup')} />
        </ListGroup>

        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <LogoMark size={36} />
          <div className="text-[13px] font-semibold">Control Money</div>
          <div className="text-[12px] text-fg-3">Tus finanzas, claras cada día</div>
        </div>
      </div>

      <BalanceSheet open={open === 'balance'} onClose={close} />
      <AccountsSheet open={open === 'accounts'} onClose={close} />
      <BudgetsSheet open={open === 'budgets'} onClose={close} />
      <CategoriesSheet open={open === 'categories'} onClose={close} />
      <NotificationsSheet open={open === 'notifications'} onClose={close} />
      <AISheet open={open === 'ai'} onClose={close} />
      <DatabaseSheet open={open === 'database'} onClose={close} />
      <BackupSheet open={open === 'backup'} onClose={close} />
    </div>
  );
}
