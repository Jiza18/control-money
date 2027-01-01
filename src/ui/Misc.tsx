import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { categoryStyle, tint } from '../lib/categories';
import { cn } from '../lib/cn';

export function CategoryIcon({ category, size = 44, className }: { category: string; size?: number; className?: string }) {
  const { icon: Icon, color } = categoryStyle(category);
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center', className)}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.34,
        background: tint(color, 0.14),
        color,
      }}
    >
      <Icon style={{ width: size * 0.45, height: size * 0.45 }} strokeWidth={2.1} />
    </span>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', className)} style={{ background: color }} />;
}

export function Badge({
  children,
  tone = 'neutral',
  className,
  icon,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'pos' | 'neg' | 'warn' | 'info' | 'accent';
  className?: string;
  icon?: ReactNode;
}) {
  const tones = {
    neutral: 'bg-card-2 text-fg-2',
    pos: 'bg-pos-soft text-pos',
    neg: 'bg-neg-soft text-neg',
    warn: 'bg-warn-soft text-warn',
    info: 'bg-info-soft text-info',
    accent: 'bg-accent-soft text-accent-ink',
  };
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap [&_svg]:size-3.5',
        tones[tone],
        className
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('flex flex-col items-center px-6 py-12 text-center', className)}
    >
      <div className="mb-4 flex size-16 items-center justify-center rounded-[22px] bg-card-2 text-fg-3 [&_svg]:size-7">
        {icon}
      </div>
      <h3 className="text-[16px] font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-[280px] text-[13.5px] leading-snug text-fg-3">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-card-2', className)} />;
}

// Aviso en línea (información, éxito, error)
export function Notice({
  tone = 'info',
  icon,
  children,
  className,
}: {
  tone?: 'info' | 'pos' | 'neg' | 'warn';
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    info: 'bg-info-soft text-info',
    pos: 'bg-pos-soft text-pos',
    neg: 'bg-neg-soft text-neg',
    warn: 'bg-warn-soft text-warn',
  };
  return (
    <div className={cn('flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[13.5px] leading-snug', tones[tone], className)}>
      {icon && <span className="mt-px shrink-0 [&_svg]:size-[18px]">{icon}</span>}
      <div className="min-w-0 flex-1 text-fg-2 [&_strong]:text-fg">{children}</div>
    </div>
  );
}

// Fila "etiqueta ........ valor" para desgloses
export function Row({
  label,
  children,
  strong,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  strong?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-3 text-[13.5px]',
        strong ? 'mt-1 border-t border-line pt-2 font-semibold text-fg' : 'text-fg-2',
        className
      )}
    >
      <span className="min-w-0 truncate">{label}</span>
      <span className="shrink-0 font-semibold">{children}</span>
    </div>
  );
}
