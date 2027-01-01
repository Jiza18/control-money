import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, Cloud, CloudDownload, CloudUpload, Download, HardDrive, RefreshCw, Upload } from 'lucide-react';
import { createRepositoryFromEnv, getRepositoryFactory } from '../../db/repositories/repositoryFactory';
import { getSyncService } from '../../db/syncService';
import { setPreferredDatabaseType } from '../../db/repositoryAdapter';
import type { DatabaseType, SyncResult } from '../../db/repositories/interfaces';
import { ENV_CONFIG, logConfig } from '../../config/env';
import { getCloudDbConfig, isCloudDbConfigValid, saveCloudDbConfig } from '../../db/cloudDbConfig';
import { deleteDatabase, resetDatabase } from '../../db/config';
import { clearStore, exportDatabase, getGoogleSheetsConfig, importDatabase, saveGoogleSheetsConfig } from '../../db';
import { validateGoogleSheetsConfig } from '../../db/googleSheetsService';
import { exportToGoogleSheets, importFromGoogleSheets } from '../../db/googleSheetsSyncService';
import { Button, Field, Notice, Sheet, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

function readPreferredType(): DatabaseType {
  let type: DatabaseType = ENV_CONFIG.DB_TYPE;
  try {
    const pref = localStorage.getItem('preferred_db_type');
    if (pref === 'local' || pref === 'turso') type = pref;
  } catch {
    // sin localStorage
  }
  return type;
}

// ---------------------------------------------------------------------------
// Almacenamiento (local / Turso) y sincronización

export function DatabaseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [dbType, setDbType] = useState<DatabaseType>(readPreferredType);
  const [connected, setConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [turso, setTurso] = useState({ url: '', authToken: '' });
  const toast = useToast();

  const checkConnection = async () => {
    try {
      const repository = await createRepositoryFromEnv();
      await repository.expenses.findAll();
      setConnected(true);
    } catch (error) {
      console.error('Error verificando conexión:', error);
      setConnected(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setDbType(readPreferredType());
    setResult(null);
    (async () => {
      try {
        const saved = await getCloudDbConfig();
        if (isCloudDbConfigValid(saved)) setTurso({ url: saved!.url, authToken: saved!.authToken });
        else setTurso({ url: ENV_CONFIG.TURSO.DATABASE_URL, authToken: ENV_CONFIG.TURSO.AUTH_TOKEN });
      } catch {
        setTurso({ url: ENV_CONFIG.TURSO.DATABASE_URL, authToken: ENV_CONFIG.TURSO.AUTH_TOKEN });
      }
      logConfig();
      checkConnection();
    })();
  }, [open]);

  const changeType = async (type: DatabaseType) => {
    try {
      setDbType(type);
      await setPreferredDatabaseType(type);
      await checkConnection();
    } catch (error) {
      console.error('Error cambiando tipo de base de datos:', error);
    }
  };

  const saveTurso = async () => {
    try {
      const updated = await saveCloudDbConfig({ url: turso.url, authToken: turso.authToken });
      setTurso({ url: updated.url, authToken: updated.authToken });
      toast.success('Credenciales guardadas en este dispositivo');
    } catch (e) {
      console.error('Error guardando configuración de Turso en IndexedDB:', e);
      toast.error('No se pudieron guardar las credenciales');
    }
  };

  const sync = async () => {
    if (syncing) return;
    setSyncing(true);
    setResult(null);
    try {
      const factory = getRepositoryFactory();
      const syncService = getSyncService();
      const localRepo = await factory.create({ type: 'local' });
      if (!turso.url || !turso.authToken) throw new Error('Configuración de Turso incompleta');
      const tursoRepo = await factory.create({ type: 'turso', turso: { url: turso.url, authToken: turso.authToken } });
      // Con Local activa se copia local → nube; con Nube activa, nube → local
      const res =
        dbType === 'local'
          ? await syncService.syncWithDirection(localRepo, tursoRepo, 'local-to-remote')
          : await syncService.syncWithDirection(tursoRepo, localRepo, 'remote-to-local');
      setResult(res);
    } catch (error) {
      setResult({ success: false, recordsTransferred: 0, conflicts: [], error: error instanceof Error ? error.message : 'Error desconocido' });
    } finally {
      setSyncing(false);
    }
  };

  const options: { type: DatabaseType; title: string; text: string; icon: ReactNode }[] = [
    { type: 'local', title: 'Local', text: 'En este navegador', icon: <HardDrive /> },
    { type: 'turso', title: 'Nube', text: 'Base de datos Turso', icon: <Cloud /> },
  ];

  return (
    <Sheet open={open} onClose={onClose} tall title="Almacenamiento" description="Elige dónde se guardan tus datos y sincroniza local con la nube.">
      <div className="flex flex-col gap-5 pt-1">
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Tipo de base de datos">
          {options.map((o) => {
            const selected = dbType === o.type;
            return (
              <motion.button
                key={o.type}
                type="button"
                role="radio"
                aria-checked={selected}
                whileTap={{ scale: 0.97 }}
                onClick={() => changeType(o.type)}
                className={cn(
                  'relative flex flex-col items-start gap-3 rounded-[22px] border p-4 text-left transition-colors',
                  selected ? 'border-fg bg-card-2' : 'border-line hover:bg-card-2/60'
                )}
              >
                <span className={cn('flex size-10 items-center justify-center rounded-xl [&_svg]:size-5', selected ? 'bg-fg text-bg' : 'bg-card-2 text-fg-2')}>{o.icon}</span>
                <span>
                  <span className="block text-[15px] font-semibold">{o.title}</span>
                  <span className="block text-[12.5px] text-fg-3">{o.text}</span>
                </span>
                {selected && (
                  <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-fg text-bg">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-[18px] bg-card-2 px-4 py-3 text-[14px]">
          <span className="text-fg-2">Estado de conexión</span>
          <span className={cn('inline-flex items-center gap-2 font-semibold', connected ? 'text-pos' : 'text-neg')}>
            <span className={cn('size-2 rounded-full', connected ? 'bg-pos' : 'bg-neg')} />
            {connected ? 'Conectado' : 'Desconectado'}
          </span>
        </div>

        <AnimatePresence initial={false}>
          {dbType === 'turso' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="flex flex-col gap-4 rounded-[22px] border border-line p-4">
                <h3 className="text-[15px] font-semibold">Credenciales de Turso</h3>
                <Field label="URL de la base de datos" htmlFor="turso-url">
                  <TextInput id="turso-url" autoComplete="off" placeholder="libsql://tu-base.turso.io" value={turso.url} onChange={(e) => setTurso((p) => ({ ...p, url: e.target.value }))} />
                </Field>
                <Field label="Token de autenticación" htmlFor="turso-token" hint="Se guarda solo en este dispositivo (IndexedDB) y no se sincroniza.">
                  <TextInput id="turso-token" type="password" autoComplete="off" placeholder="eyJ…" value={turso.authToken} onChange={(e) => setTurso((p) => ({ ...p, authToken: e.target.value }))} />
                </Field>
                <Button variant="secondary" onClick={saveTurso}>
                  Guardar credenciales
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col gap-2">
          <Button size="lg" block disabled={syncing || !connected} onClick={sync} icon={<RefreshCw className={cn(syncing && 'animate-spin')} />}>
            {syncing ? 'Sincronizando…' : 'Sincronizar bases de datos'}
          </Button>
          <p className="px-1 text-center text-[12.5px] text-fg-3">
            {dbType === 'local' ? 'Copia tus datos locales a la nube.' : 'Copia los datos de la nube a este dispositivo.'}
          </p>
        </div>

        {result && (
          <Notice tone={result.success ? 'pos' : 'neg'}>
            <strong>{result.success ? 'Sincronización completada' : 'Error en la sincronización'}</strong>
            {result.success && <div>{result.recordsTransferred} registros transferidos</div>}
            {result.error && <div>{result.error}</div>}
            {result.conflicts?.length > 0 && (
              <ul className="mt-1 list-disc pl-4">
                {result.conflicts.map((c, i) => (
                  <li key={i}>
                    Tabla: {c.table}, registro: {c.recordId}
                  </li>
                ))}
              </ul>
            )}
          </Notice>
        )}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Copia de seguridad y zona de peligro

type DangerKey = 'expenses' | 'balance' | 'reset' | 'delete';

export function BackupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<DangerKey | null>(null);
  const dbLabel = readPreferredType() === 'local' ? 'Local' : 'Nube';

  useEffect(() => {
    if (open) setConfirm(null);
  }, [open]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await exportDatabase();
      // Las fechas se guardan marcadas para poder reconstruirlas al importar
      const json = JSON.stringify(
        data,
        (_key, value) => (value instanceof Date ? { __type: 'Date', value: value.toISOString() } : value),
        2
      );
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `expense-tracker-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 0);
      toast.success('Copia de seguridad exportada');
    } catch (error) {
      console.error('Error al exportar la base de datos:', error);
      toast.error('Error al exportar la base de datos');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setImporting(true);
      try {
        const text = await file.text();
        const data = JSON.parse(text, (_key, value) =>
          value && typeof value === 'object' && value.__type === 'Date' ? new Date(value.value) : value
        );
        await importDatabase(data);
        toast.success('Datos importados correctamente');
        document.dispatchEvent(new Event('expenseAdded'));
      } catch (error) {
        console.error('Error al importar la base de datos:', error);
        toast.error('Error al importar. Asegúrate de que el archivo es válido.');
      } finally {
        setImporting(false);
      }
    };
    input.click();
  };

  const runDanger = async (key: DangerKey) => {
    setBusy(true);
    try {
      if (key === 'expenses' || key === 'balance') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ok = await clearStore(key as any);
        if (ok) toast.success(`Datos de ${key} borrados`);
        else toast.error(`La tabla ${key} no existe`);
        document.dispatchEvent(new Event('expenseAdded'));
      } else if (key === 'reset') {
        await resetDatabase();
        toast.success('Base de datos reiniciada: se han vuelto a crear todas las tablas');
      } else {
        await deleteDatabase();
        toast.success('Base de datos eliminada. Recarga la aplicación para crear una nueva.');
      }
    } catch (error) {
      console.error('Error en la acción de la zona de peligro:', error);
      toast.error(`Error: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const danger: { key: DangerKey; title: string; text: string; label: string }[] = [
    { key: 'expenses', title: 'Borrar gastos', text: 'Elimina todos los gastos.', label: 'Borrar' },
    { key: 'balance', title: 'Borrar balance', text: 'Elimina el saldo y los ingresos guardados.', label: 'Borrar' },
    { key: 'reset', title: 'Reiniciar base de datos', text: 'Borra todos los datos y vuelve a crear la estructura.', label: 'Reiniciar' },
    { key: 'delete', title: 'Eliminar base de datos', text: 'La elimina por completo, sin recrearla.', label: 'Eliminar' },
  ];

  return (
    <Sheet open={open} onClose={onClose} tall title="Copia de seguridad" description={`Descarga o restaura todos tus datos (${dbLabel}) en un archivo JSON.`}>
      <div className="flex flex-col gap-6 pt-1">
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={handleExport} disabled={exporting} className="card flex flex-col items-start gap-3 p-4 text-left transition hover:bg-card-2 disabled:opacity-50">
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-fg">
              <Download className={cn('size-5', exporting && 'animate-bounce')} />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">Exportar</span>
              <span className="block text-[12.5px] text-fg-3">Descargar JSON</span>
            </span>
          </button>
          <button type="button" onClick={handleImport} disabled={importing} className="card flex flex-col items-start gap-3 p-4 text-left transition hover:bg-card-2 disabled:opacity-50">
            <span className="flex size-10 items-center justify-center rounded-xl bg-card-2 text-fg">
              <Upload className={cn('size-5', importing && 'animate-bounce')} />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">Importar</span>
              <span className="block text-[12.5px] text-fg-3">Restaurar un JSON</span>
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="px-1 text-[13px] font-semibold text-neg">Zona de peligro</h3>
          <p className="px-1 text-[12.5px] leading-snug text-fg-3">Estas acciones borran datos y no se pueden deshacer. Haz antes una copia de seguridad.</p>
          <div className="mt-1 divide-y divide-line overflow-hidden rounded-[22px] border border-neg/25">
            {danger.map((d) => (
              <div key={d.key}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold">{d.title}</div>
                    <div className="text-[12.5px] text-fg-3">{d.text}</div>
                  </div>
                  <Button size="sm" variant="danger-soft" onClick={() => setConfirm(confirm === d.key ? null : d.key)}>
                    {d.label}
                  </Button>
                </div>
                <AnimatePresence initial={false}>
                  {confirm === d.key && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <div className="flex items-center gap-2 bg-neg-soft px-4 py-3">
                        <span className="min-w-0 flex-1 text-[12.5px] font-medium text-neg">¿Seguro? No se puede deshacer.</span>
                        <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                          Cancelar
                        </Button>
                        <Button size="sm" variant="danger" loading={busy} onClick={() => runDanger(d.key)}>
                          Sí, {d.label.toLowerCase()}
                        </Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Google Sheets: sincronización y conexión

interface SheetsConfig {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiry: Date;
  spreadsheetId: string;
  sheetName: string;
  lastSync: Date | null;
}

export function GoogleSheetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [config, setConfig] = useState<SheetsConfig>({
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
    clientSecret: import.meta.env.VITE_GOOGLE_CLIENT_SECRET || '',
    accessToken: '',
    refreshToken: '',
    tokenExpiry: new Date(),
    spreadsheetId: import.meta.env.VITE_GOOGLE_SHEET_ID || '',
    sheetName: import.meta.env.VITE_GOOGLE_SHEET_NAME || '',
    lastSync: null,
  });
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | 'save' | null>(null);

  const load = async () => {
    try {
      const configs = await getGoogleSheetsConfig();
      const saved = Array.isArray(configs) ? (configs[0] as unknown as SheetsConfig | undefined) : undefined;
      if (saved) {
        setConfig(saved);
        if (saved.lastSync) setLastSync(new Date(saved.lastSync));
      }
    } catch (error) {
      console.error('Error loading Google Sheets config:', error);
      toast.error('Error al cargar la configuración de Google Sheets');
    }
  };

  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async (kind: 'export' | 'import') => {
    setBusy(kind);
    try {
      const saved = await getGoogleSheetsConfig();
      if (!saved) throw new Error('No hay configuración de Google Sheets. Configura primero la conexión.');
      const result = kind === 'export' ? await exportToGoogleSheets() : await importFromGoogleSheets();
      setLastSync(result.lastSync);
      toast.success(kind === 'export' ? 'Datos exportados a Google Sheets' : 'Datos importados desde Google Sheets');
    } catch (error) {
      console.error('Error con Google Sheets:', error);
      toast.error(error instanceof Error ? error.message : 'Error con Google Sheets');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      if (!config.spreadsheetId || !config.sheetName) throw new Error('El ID de la hoja y el nombre son obligatorios');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const valid = await validateGoogleSheetsConfig(config as any);
      if (!valid) throw new Error('La configuración no es válida. Revisa las credenciales y los datos de la hoja.');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await saveGoogleSheetsConfig({ ...config, lastSync: null } as any);
      toast.success('Configuración guardada');
    } catch (error) {
      console.error('Error saving Google Sheets config:', error);
      toast.error(error instanceof Error ? error.message : 'Error al guardar la configuración');
    } finally {
      setBusy(null);
    }
  };

  const authenticate = () => {
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${config.clientId}&redirect_uri=${window.location.origin}/oauth-callback&response_type=code&scope=https://www.googleapis.com/auth/spreadsheets&access_type=offline&prompt=consent`;
    window.location.href = authUrl;
  };

  return (
    <Sheet open={open} onClose={onClose} tall title="Google Sheets" description="Exporta los totales de gastos y el balance a una hoja, o importa sus cambios.">
      <div className="flex flex-col gap-6 pt-1">
        <div className="flex flex-col gap-3">
          <div className="rounded-[18px] bg-card-2 px-4 py-3 text-[13.5px] text-fg-2">
            {lastSync ? `Última sincronización: ${format(lastSync, "d MMM yyyy 'a las' HH:mm", { locale: es })}` : 'Aún no se ha sincronizado'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={<CloudUpload />} loading={busy === 'export'} disabled={busy !== null} onClick={() => run('export')}>
              Exportar
            </Button>
            <Button variant="secondary" icon={<CloudDownload />} loading={busy === 'import'} disabled={busy !== null} onClick={() => run('import')}>
              Importar
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="px-1 text-[15px] font-semibold">Conexión</h3>
          <Field label="ID de cliente" htmlFor="gs-client">
            <TextInput id="gs-client" value={config.clientId} onChange={(e) => setConfig({ ...config, clientId: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Secreto de cliente" htmlFor="gs-secret">
            <TextInput id="gs-secret" type="password" value={config.clientSecret} onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="ID de la hoja de cálculo" htmlFor="gs-sheet">
            <TextInput id="gs-sheet" value={config.spreadsheetId} onChange={(e) => setConfig({ ...config, spreadsheetId: e.target.value })} />
          </Field>
          <Field label="Nombre de la hoja" htmlFor="gs-name">
            <TextInput id="gs-name" value={config.sheetName} onChange={(e) => setConfig({ ...config, sheetName: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" loading={busy === 'save'} disabled={busy !== null} onClick={save}>
              Guardar
            </Button>
            <Button variant="inverse" disabled={busy !== null} onClick={authenticate}>
              Autenticar con Google
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
