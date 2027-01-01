import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card', className)} {...props} />;
}

interface SectionProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}

// Bloque con título pequeño encima (estilo iOS) y su contenido
export function Section({ title, subtitle, action, children, className, id }: SectionProps) {
  return (
    <section className={cn('flex flex-col gap-3', className)} aria-labelledby={id}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            {title && (
              <h2 id={id} className="text-[17px] font-semibold tracking-tight text-fg">
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-0.5 text-[13px] text-fg-3">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-line', className)} />;
}

export function Stat({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-[12px] font-medium text-fg-3">{label}</div>
      <div className="mt-0.5 text-[15px] font-semibold text-fg">{children}</div>
    </div>
  );
}
