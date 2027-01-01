import {
  Landmark,
  House,
  UtensilsCrossed,
  CarFront,
  Clapperboard,
  HeartPulse,
  PiggyBank,
  Shapes,
  ShoppingCart,
  ShoppingBag,
  Coffee,
  Beer,
  Fuel,
  Plane,
  Dumbbell,
  GraduationCap,
  Baby,
  Dog,
  Gift,
  Shirt,
  Smartphone,
  Wifi,
  Zap,
  Droplets,
  Wrench,
  BookOpen,
  Gamepad2,
  Music,
  Scissors,
  Pill,
  Briefcase,
  Sparkles,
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

// Iconos que se pueden elegir para una categoría propia (la clave es lo que se guarda)
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  cart: ShoppingCart,
  bag: ShoppingBag,
  food: UtensilsCrossed,
  coffee: Coffee,
  drinks: Beer,
  car: CarFront,
  fuel: Fuel,
  plane: Plane,
  home: House,
  power: Zap,
  water: Droplets,
  wifi: Wifi,
  phone: Smartphone,
  health: HeartPulse,
  pill: Pill,
  gym: Dumbbell,
  beauty: Scissors,
  clothes: Shirt,
  study: GraduationCap,
  books: BookOpen,
  games: Gamepad2,
  music: Music,
  movies: Clapperboard,
  kids: Baby,
  pets: Dog,
  gift: Gift,
  repair: Wrench,
  work: Briefcase,
  bank: Landmark,
  savings: PiggyBank,
  sparkles: Sparkles,
  other: Shapes,
};

export const CATEGORY_COLORS = [
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#14B8A6',
  '#06B6D4',
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#F43F5E',
  '#A16207',
  '#64748B',
];

// Categorías propias cargadas de la BD activa (ver CategoriesProvider)
let custom: { name: string; icon: string; color: string }[] = [];

export function setCustomCategories(list: { name: string; icon: string; color: string }[]) {
  custom = list;
}

export const isBuiltInCategory = (name: string) => (CATEGORIES as readonly string[]).includes(name);

// De serie + propias, en el orden en que se muestran al elegir
export const allCategories = (): string[] => [...CATEGORIES.filter((c) => c !== 'Otros'), ...custom.map((c) => c.name), 'Otros'];

// Nombre corto para rejillas de iconos
export const categoryShortLabel = (name: string) => (name === 'Entretenimiento' ? 'Ocio' : name);

export const categoryStyle = (category: string): CategoryStyle => {
  if (styles[category]) return styles[category];
  const own = custom.find((c) => c.name === category);
  if (own) return { icon: CATEGORY_ICONS[own.icon] ?? Shapes, color: own.color };
  return styles['Otros'];
};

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
