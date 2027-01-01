import clsx, { type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Resuelve conflictos de clases (h-12 + h-10 → h-10) también con los colores propios del tema
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        'bg', 'bg-elev', 'card', 'card-2', 'card-3', 'line', 'line-strong', 'fg', 'fg-2', 'fg-3',
        'accent', 'accent-strong', 'accent-fg', 'accent-ink', 'accent-soft', 'pos', 'pos-soft', 'neg',
        'neg-soft', 'warn', 'warn-soft', 'info', 'info-soft', 'hero', 'hero-fg', 'overlay',
      ],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
