import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { usePrivacy } from '../contexts/PrivacyContext';
import { formatCurrency } from '../utils/formatters';
import { cn } from '../lib/cn';

export type Tone = 'default' | 'muted' | 'pos' | 'neg' | 'warn' | 'accent' | 'inherit';

const tones: Record<Tone, string> = {
  default: 'text-fg',
  muted: 'text-fg-3',
  pos: 'text-pos',
  neg: 'text-neg',
  warn: 'text-warn',
  accent: 'text-accent-ink',
  inherit: '',
};

interface MoneyProps {
  value: number;
  tone?: Tone;
  className?: string;
  // Muestra + en positivos (movimientos)
  signed?: boolean;
  // Anima el cambio de cifra
  animated?: boolean;
  // Céntimos más pequeños y atenuados (cifras grandes)
  splitDecimals?: boolean;
  // Oculta aunque el modo privacidad esté desactivado
  hidden?: boolean;
}

function useAnimatedValue(value: number, enabled: boolean) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (!enabled || reduce) {
      setDisplay(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, enabled, reduce]);

  return enabled && !reduce ? display : value;
}

export function Money({ value, tone = 'default', className, signed, animated, splitDecimals, hidden }: MoneyProps) {
  const { privacyMode } = usePrivacy();
  const shown = useAnimatedValue(Math.round(value * 100) / 100, Boolean(animated));
  const masked = privacyMode || hidden;

  if (masked) {
    return (
      <span className={cn('tabular tracking-tight', tones[tone], className)} aria-label="Importe oculto">
        ••••• €
      </span>
    );
  }

  const text = formatCurrency(Math.round(shown * 100) / 100);
  const prefix = signed && value > 0 ? '+' : '';

  if (splitDecimals) {
    // "1.234,56 €" → "1.234" + ",56 €"
    const m = text.match(/^(.*?)([.,]\d{2})(\s?€)$/);
    if (m) {
      return (
        <span className={cn('tabular tracking-tight', tones[tone], className)}>
          {prefix}
          {m[1]}
          <span className="text-[0.55em] font-semibold opacity-55 tracking-normal">
            {m[2]}
            {m[3]}
          </span>
        </span>
      );
    }
  }

  return (
    <span className={cn('tabular tracking-tight whitespace-nowrap', tones[tone], className)}>
      {prefix}
      {text}
    </span>
  );
}
