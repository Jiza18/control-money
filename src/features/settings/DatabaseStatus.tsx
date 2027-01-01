import { useEffect, useState } from 'react';
import { Cloud, HardDrive, Loader2 } from 'lucide-react';
import { setPreferredDatabaseType } from '../../db';
import { getCurrentRepository } from '../../db/repositoryAdapter';
import { getDatabaseStatusInfo } from '../../db/repositories/repositoryFactory';
import { cn } from '../../lib/cn';

type DbType = 'local' | 'turso';

function readPreferred(): DbType {
  try {
    const preferred = localStorage.getItem('preferred_db_type');
    if (preferred === 'local' || preferred === 'turso') return preferred;
  } catch {
    // sin localStorage
  }
  return (import.meta.env.VITE_DB_TYPE || 'local') as DbType;
}

function readActive(fallback: DbType): DbType {
  try {
    const active = localStorage.getItem('active_db_type');
    if (active === 'local' || active === 'turso') return active;
  } catch {
    // sin localStorage
  }
  return fallback;
}

// Dónde se guardan los datos (local o nube) con estado de conexión y selector
export default function DatabaseStatus({ compact }: { compact?: boolean }) {
  const [dbType, setDbType] = useState<DbType>(readPreferred);
  const [activeType, setActiveType] = useState<DbType>(() => readActive(readPreferred()));
  const [connected, setConnected] = useState<boolean | null>(null);
  const [fallback, setFallback] = useState(() => getDatabaseStatusInfo().fallbackReason);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    try {
      setBusy(true);
      const repo = await getCurrentRepository();
      await repo.expenses.findAll();
      setConnected(true);
      setActiveType(readActive(dbType));
      setFallback(getDatabaseStatusInfo().fallbackReason);
    } catch {
      setConnected(false);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    check();
    const handler = (e: Event) => {
      const next = (e as CustomEvent)?.detail?.type as DbType | undefined;
      setDbType(next === 'local' || next === 'turso' ? next : readPreferred());
      check();
    };
    window.addEventListener('dbTypeChanged', handler);
    return () => window.removeEventListener('dbTypeChanged', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = async (next: DbType) => {
    if (next === dbType) return;
    try {
      setBusy(true);
      setConnected(null);
      await setPreferredDatabaseType(next);
      setDbType(next);
      await check();
    } catch (e) {
      console.error('Error al cambiar el tipo de BD:', e);
    } finally {
      setBusy(false);
    }
  };

  const dot = busy || fallback ? 'bg-warn' : connected === true ? 'bg-pos' : connected === false ? 'bg-neg' : 'bg-fg-3';
  const Icon = activeType === 'turso' ? Cloud : HardDrive;
  const label = activeType === 'turso' ? 'Nube (Turso)' : fallback ? 'Local · nube no disponible' : 'Local';

  return (
    <label className={cn('relative flex items-center gap-2.5 rounded-2xl border border-line bg-card px-3', compact ? 'h-11' : 'h-12')}>
      <span className="relative flex size-7 items-center justify-center rounded-lg bg-card-2">
        <Icon className="size-4 text-fg-2" />
        <span className={cn('absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-card', dot)} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] leading-tight font-medium text-fg-3">Datos</span>
        <span className="block truncate text-[13.5px] leading-tight font-semibold">{label}</span>
      </span>
      {busy && <Loader2 className="size-4 animate-spin text-fg-3" />}
      <select
        aria-label="Tipo de base de datos"
        value={dbType}
        disabled={busy}
        onChange={(e) => change(e.target.value as DbType)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="local">Local</option>
        <option value="turso">Nube (Turso)</option>
      </select>
    </label>
  );
}
