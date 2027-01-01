import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn';

// Fila de lista estilo ajustes: icono, título, subtítulo y valor/chevron
export function ListRow({
  icon,
  iconBg,
  title,
  subtitle,
  value,
  onClick,
  chevron = true,
  danger,
}: {
  icon?: ReactNode;
  iconBg?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  danger?: boolean;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors',
        onClick && 'hover:bg-card-2 active:bg-card-2'
      )}
    >
      {icon && (
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-[11px] text-white [&_svg]:size-[18px]"
          style={{ background: iconBg ?? 'var(--fg)' }}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[15px] font-medium', danger ? 'text-neg' : 'text-fg')}>{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-[12.5px] text-fg-3">{subtitle}</span>}
      </span>
      {value && <span className="shrink-0 text-[14px] text-fg-3">{value}</span>}
      {onClick && chevron && <ChevronRight className="size-[18px] shrink-0 text-fg-3" />}
    </Comp>
  );
}

export function ListGroup({ title, children, footer }: { title?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {title && <h2 className="px-4 text-[12.5px] font-semibold tracking-wide text-fg-3 uppercase">{title}</h2>}
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
      {footer && <p className="px-4 text-[12.5px] leading-snug text-fg-3">{footer}</p>}
    </div>
  );
}
