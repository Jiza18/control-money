import { forwardRef, useEffect, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatAmountInput, parseAmount } from '../utils/formatters';
import { fromDateInput, toDateInput } from '../lib/dates';
import { cn } from '../lib/cn';

interface FieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, hint, error, htmlFor, children, className }: FieldProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="px-1 text-[13px] font-medium text-fg-2">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="px-1 text-[12.5px] font-medium text-neg">{error}</p>
      ) : hint ? (
        <p className="px-1 text-[12.5px] leading-snug text-fg-3">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputBase =
  'h-12 w-full rounded-2xl border border-transparent bg-card-2 px-4 text-[16px] text-fg placeholder:text-fg-3 outline-none transition-[border-color,background-color,box-shadow] focus:border-accent-ink/50 focus:bg-card focus:ring-4 focus:ring-accent-soft disabled:opacity-50';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { suffix?: ReactNode; invalid?: boolean }>(
  function TextInput({ className, suffix, invalid, ...props }, ref) {
    if (suffix) {
      return (
        <div className="relative">
          <input ref={ref} className={cn(inputBase, 'pr-12', invalid && 'border-neg/60', className)} {...props} />
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[15px] font-medium text-fg-3">
            {suffix}
          </span>
        </div>
      );
    }
    return <input ref={ref} className={cn(inputBase, invalid && 'border-neg/60', className)} {...props} />;
  }
);

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  { className, ...props },
  ref
) {
  return <textarea ref={ref} className={cn(inputBase, 'h-auto min-h-[88px] resize-none py-3', className)} {...props} />;
});

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(inputBase, 'appearance-none pr-10', className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-fg-3" />
    </div>
  );
}

// Fecha con el selector nativo (el mejor en móvil). Trabaja con Date en hora local.
export function DateInput({
  value,
  onChange,
  min,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min'> & {
  value: Date | undefined | null;
  onChange: (date: Date | undefined) => void;
  min?: Date;
}) {
  return (
    <input
      type="date"
      className={cn(inputBase, 'appearance-none', className)}
      value={toDateInput(value)}
      min={min ? toDateInput(min) : undefined}
      onChange={(e) => onChange(fromDateInput(e.target.value))}
      {...props}
    />
  );
}

type AmountInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | undefined | null;
  // En cada cambio válido; undefined si el campo queda vacío
  onValueChange: (value: number | undefined) => void;
  integer?: boolean;
  suffix?: ReactNode;
  invalid?: boolean;
};

// Campo numérico de texto con teclado decimal: acepta «12,50», «12.50» y «1.240,50» y se puede
// dejar vacío (<input type="number"> rechaza la coma en el móvil y vaciaba el campo).
export const AmountInput = forwardRef<HTMLInputElement, AmountInputProps>(function AmountInput(
  { value, onValueChange, integer = false, suffix = '€', className, invalid, ...props },
  ref
) {
  const [text, setText] = useState(value ? formatAmountInput(value) : '');

  // Si el valor cambia desde fuera (reset, cálculo), se refleja; mientras se escribe, no
  useEffect(() => {
    const current = parseAmount(text);
    if ((current ?? 0) !== (value ?? 0) && current !== null) setText(value ? formatAmountInput(value) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <TextInput
      ref={ref}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      suffix={suffix}
      invalid={invalid}
      className={cn('tabular font-semibold', className)}
      value={text}
      onChange={(e) => {
        const allowed = integer ? /[^\d]/g : /[^\d.,-]/g;
        const next = e.target.value.replace(allowed, '');
        setText(next);
        const parsed = parseAmount(next);
        if (parsed !== null) onValueChange(integer && parsed !== undefined ? Math.trunc(parsed) : parsed);
      }}
      {...props}
    />
  );
});

// Importe editable en línea que guarda al salir del campo o con Enter (no en cada tecla)
export function InlineAmount({
  value,
  onCommit,
  ariaLabel,
  placeholder,
  hidden,
  className,
  id,
}: {
  value: number | undefined;
  onCommit: (value: number | undefined) => void | Promise<void>;
  ariaLabel: string;
  placeholder?: string;
  hidden?: boolean;
  className?: string;
  id?: string;
}) {
  const [text, setText] = useState(formatAmountInput(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => setText(formatAmountInput(value)), [value]);

  const commit = async () => {
    setFocused(false);
    const parsed = parseAmount(text);
    if (parsed === null) {
      setText(formatAmountInput(value));
      return;
    }
    if (parsed === value) return;
    await onCommit(parsed);
  };

  return (
    <div className={cn('relative w-32 shrink-0', className)}>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={hidden && !focused ? '•••••' : text}
        readOnly={hidden}
        onFocus={() => setFocused(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className={cn(
          'tabular h-10 w-full rounded-xl border border-transparent bg-card-2 pr-7 pl-3 text-right text-[16px] font-semibold text-fg outline-none transition placeholder:font-normal placeholder:text-fg-3 focus:border-accent-ink/50 focus:bg-card focus:ring-4 focus:ring-accent-soft'
        )}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-fg-3">€</span>
    </div>
  );
}
