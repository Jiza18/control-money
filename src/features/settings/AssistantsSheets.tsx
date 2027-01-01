import { useEffect, useState } from 'react';
import { BellRing, ExternalLink, Eye, EyeOff, KeyRound } from 'lucide-react';
import { getAIConfig, saveAIConfig } from '../../db/aiConfigService';
import { Button, Field, Notice, Sheet, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';

export function NotificationsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission>(supported ? Notification.permission : 'default');

  useEffect(() => {
    if (open && supported) setPermission(Notification.permission);
  }, [open, supported]);

  const request = async () => {
    if (!supported) {
      toast.error('Tu navegador no soporta notificaciones');
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === 'granted') toast.success('Recordatorios activados');
    else if (result === 'denied') toast.error('Permiso denegado');
  };

  const test = () => {
    if (Notification.permission === 'granted') {
      new Notification('Control Money — Prueba', {
        body: 'Los recordatorios de pagos están funcionando correctamente.',
        icon: '/logo.svg',
        tag: 'test-notification',
      });
      toast.info('Notificación de prueba enviada');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Recordatorios de pagos" description="Avisos cuando tengas pagos recurrentes en los próximos 7 días.">
      <div className="flex flex-col gap-4 pt-1">
        {!supported ? (
          <Notice tone="warn">Tu navegador no soporta notificaciones push.</Notice>
        ) : permission === 'granted' ? (
          <Notice tone="pos" icon={<BellRing />}>
            Los recordatorios están activos. Solo se avisa una vez al día, al abrir la app.
          </Notice>
        ) : permission === 'denied' ? (
          <Notice tone="neg">El permiso fue denegado. Para activarlos, permite las notificaciones para este sitio en la configuración del navegador.</Notice>
        ) : (
          <Notice tone="info">Aún no has concedido permiso de notificaciones.</Notice>
        )}
        {supported && permission !== 'granted' && (
          <Button size="lg" block icon={<BellRing />} onClick={request}>
            Activar recordatorios
          </Button>
        )}
        {supported && permission === 'granted' && (
          <Button size="lg" block variant="secondary" onClick={test}>
            Probar notificación
          </Button>
        )}
      </div>
    </Sheet>
  );
}

export function AISheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [apiKey, setApiKey] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    getAIConfig().then((config) => setApiKey(config?.apiKey ?? ''));
  }, [open]);

  const save = async () => {
    if (!apiKey.trim()) {
      toast.error('Introduce tu API key de Anthropic');
      return;
    }
    setSaving(true);
    try {
      await saveAIConfig({ apiKey: apiKey.trim(), updatedAt: new Date() });
      toast.success('API key guardada');
      onClose();
    } catch {
      toast.error('Error al guardar la API key');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Inteligencia artificial"
      description="Escanea tickets con Claude y el gasto se rellena solo."
      footer={
        <Button size="lg" block loading={saving} onClick={save}>
          Guardar API key
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <Field label="API key de Anthropic" htmlFor="ai-key" hint="Se guarda solo en este navegador.">
          <div className="relative">
            <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fg-3" />
            <TextInput
              id="ai-key"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              placeholder="sk-ant-…"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="pr-12 pl-10 font-mono text-[14px]"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Ocultar API key' : 'Mostrar API key'}
              className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-xl text-fg-3 hover:text-fg"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <a
          href="https://console.anthropic.com/settings/keys"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-1 text-[13.5px] font-semibold text-accent-ink"
        >
          Consigue una en console.anthropic.com <ExternalLink className="size-3.5" />
        </a>
      </div>
    </Sheet>
  );
}
