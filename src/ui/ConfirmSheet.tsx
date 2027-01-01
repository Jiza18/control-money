import { useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Sheet } from './Sheet';
import { Button } from './Button';

export function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel = 'Eliminar',
  destructive = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      header={<span className="sr-only">{title}</span>}
    >
      <div className="flex flex-col items-center pt-3 text-center">
        <div className={destructive ? 'mb-4 flex size-14 items-center justify-center rounded-[20px] bg-neg-soft text-neg' : 'mb-4 flex size-14 items-center justify-center rounded-[20px] bg-card-2 text-fg'}>
          <AlertTriangle className="size-6" />
        </div>
        <h3 className="text-[19px] font-semibold tracking-tight">{title}</h3>
        {description && <p className="mt-1.5 max-w-sm text-[14px] leading-snug text-fg-3">{description}</p>}
        <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
          <Button variant="secondary" size="lg" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            size="lg"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
