import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'danger-soft' | 'inverse';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-strong shadow-[0_1px_0_rgb(255_255_255/0.35)_inset,0_6px_16px_-8px_rgb(120_170_20/0.55)]',
  secondary: 'bg-card-2 text-fg hover:bg-card-3',
  ghost: 'bg-transparent text-fg-2 hover:bg-card-2 hover:text-fg',
  outline: 'bg-transparent text-fg border border-line-strong hover:bg-card-2',
  danger: 'bg-neg text-white hover:opacity-90',
  'danger-soft': 'bg-neg-soft text-neg hover:bg-neg hover:text-white',
  inverse: 'bg-fg text-bg hover:opacity-90',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[13px] gap-1.5 rounded-xl',
  md: 'h-11 px-4.5 text-sm gap-2 rounded-2xl',
  lg: 'h-14 px-6 text-[15px] gap-2 rounded-[18px]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, loading, block, className, children, disabled, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center font-semibold whitespace-nowrap',
        'transition-[background-color,color,opacity,transform,box-shadow] duration-150 active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-45',
        '[&_svg]:size-[1.15em] [&_svg]:shrink-0',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className
      )}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" /> : icon}
      {children}
      {iconRight}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'ghost' | 'soft' | 'solid' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', className, children, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-150 active:scale-90',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'size-8 [&_svg]:size-4',
        size === 'md' && 'size-10 [&_svg]:size-[18px]',
        size === 'lg' && 'size-12 [&_svg]:size-5',
        variant === 'ghost' && 'text-fg-2 hover:bg-card-2 hover:text-fg',
        variant === 'soft' && 'bg-card-2 text-fg hover:bg-card-3',
        variant === 'solid' && 'bg-fg text-bg hover:opacity-90',
        variant === 'danger' && 'text-fg-2 hover:bg-neg-soft hover:text-neg',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});
