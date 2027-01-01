import { useId, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '../lib/cn';
import { tap } from '../lib/haptics';

// Control segmentado con indicador animado
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}) {
  const id = useId();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('relative flex rounded-2xl bg-card-2 p-1', size === 'sm' ? 'h-9' : 'h-11', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) tap(5);
              onChange(o.value);
            }}
            className={cn(
              'relative z-0 flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 font-semibold whitespace-nowrap transition-colors',
              size === 'sm' ? 'text-[12.5px]' : 'text-[13.5px]',
              active ? 'text-fg' : 'text-fg-3 hover:text-fg-2'
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-10 rounded-xl bg-card shadow-[0_1px_3px_rgb(0_0_0/0.08),0_0_0_1px_var(--line)]"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  icon,
  className,
  color,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  color?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold whitespace-nowrap transition-all active:scale-95',
        selected
          ? 'border-fg bg-fg text-bg'
          : 'border-line-strong bg-transparent text-fg-2 hover:border-fg-3 hover:text-fg'
      , className)}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {icon}
      {children}
    </button>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn('flex cursor-pointer items-start gap-3 py-1', disabled && 'opacity-50')}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] leading-snug text-fg-3">{description}</span>}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          tap(6);
          onChange(!checked);
        }}
        className={cn(
          'relative mt-0.5 inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200',
          checked ? 'bg-pos' : 'bg-card-3'
        )}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
          className={cn('block size-6 rounded-full bg-white shadow-[0_2px_4px_rgb(0_0_0/0.2)]', checked && 'ml-auto')}
        />
      </button>
    </label>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-3 rounded-2xl py-1 text-left"
    >
      <span
        className={cn(
          'mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors',
          checked ? 'border-fg bg-fg text-bg' : 'border-line-strong'
        )}
      >
        {checked && <Check className="size-3.5" strokeWidth={3.2} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] leading-snug text-fg-3">{description}</span>}
      </span>
    </button>
  );
}

// Botón redondo de pagado/pendiente con animación de check
export function PayCheck({
  paid,
  onToggle,
  label,
  size = 28,
}: {
  paid: boolean;
  onToggle: () => void;
  label: string;
  size?: number;
}) {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={paid}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.82 }}
      onClick={(e) => {
        e.stopPropagation();
        tap(paid ? 6 : 12);
        onToggle();
      }}
      className="relative -m-2 flex shrink-0 items-center justify-center p-2"
    >
      <motion.span
        initial={false}
        animate={{
          backgroundColor: paid ? 'var(--pos)' : 'rgba(0,0,0,0)',
          borderColor: paid ? 'var(--pos)' : 'var(--line-strong)',
          scale: paid ? [1, 1.18, 1] : 1,
        }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-center rounded-full border-2"
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden>
          <motion.path
            d="M5 12.5l4.2 4.2L19 7"
            stroke="white"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: paid ? 1 : 0, opacity: paid ? 1 : 0 }}
            transition={{ duration: 0.3, delay: paid ? 0.05 : 0 }}
          />
        </svg>
      </motion.span>
    </motion.button>
  );
}
