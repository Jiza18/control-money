import {
  Landmark,
  House,
  UtensilsCrossed,
  CarFront,
  Clapperboard,
  HeartPulse,
  PiggyBank,
  Shapes,
  type LucideIcon,
} from 'lucide-react';

export const CATEGORIES = [
  'Préstamos',
  'Gastos Fijos',
  'Comida',
  'Transporte',
  'Entretenimiento',
  'Salud',
  'Ahorro',
  'Otros',
] as const;

interface CategoryStyle {
  icon: LucideIcon;
  color: string; // Tono principal (icono, barras)
}

const styles: Record<string, CategoryStyle> = {
  'Préstamos': { icon: Landmark, color: '#8B5CF6' },
  'Gastos Fijos': { icon: House, color: '#3B82F6' },
  'Comida': { icon: UtensilsCrossed, color: '#F97316' },
  'Transporte': { icon: CarFront, color: '#06B6D4' },
  'Entretenimiento': { icon: Clapperboard, color: '#EC4899' },
  'Salud': { icon: HeartPulse, color: '#F43F5E' },
  'Ahorro': { icon: PiggyBank, color: '#22C55E' },
  'Otros': { icon: Shapes, color: '#8D8D95' },
};

export const categoryStyle = (category: string): CategoryStyle => styles[category] ?? styles['Otros'];

export const FREQUENCIES = [
  { value: 'one-time', label: 'Una vez', short: 'Puntual' },
  { value: 'monthly', label: 'Mensual', short: 'Mensual' },
  { value: 'bi-monthly', label: 'Cada 2 meses', short: 'Bimestral' },
  { value: 'quarterly', label: 'Trimestral', short: 'Trimestral' },
  { value: 'annual', label: 'Anual', short: 'Anual' },
] as const;

export const frequencyLabel = (value: string) =>
  FREQUENCIES.find((f) => f.value === value)?.short ?? value;

// Colores para las cuentas (los mismos que ya había guardados en la BD siguen funcionando)
export const ACCOUNT_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#64748B',
];

// Color con transparencia a partir de un hex (#RRGGBB)
export function tint(hex: string, alpha: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
}
