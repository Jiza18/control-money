import { format, isSameMonth } from 'date-fns';
import { es } from 'date-fns/locale';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const monthName = (date: Date) => format(date, 'MMMM', { locale: es });
export const monthLabel = (date: Date) => capitalize(format(date, 'MMMM yyyy', { locale: es }));
export const monthTitle = (date: Date) =>
  date.getFullYear() === new Date().getFullYear() ? capitalize(monthName(date)) : monthLabel(date);
export const shortDate = (date: Date | string) => format(new Date(date), 'd MMM', { locale: es });
export const longDate = (date: Date | string) => format(new Date(date), 'd MMM yyyy', { locale: es });
export const todayLabel = () => capitalize(format(new Date(), "EEEE, d 'de' MMMM", { locale: es }));
export const isCurrentMonth = (date: Date) => isSameMonth(date, new Date());

// Valor para <input type="date"> en hora local (toISOString usaría UTC y podría restar un día)
export const toDateInput = (date: Date | undefined | null) =>
  date ? format(new Date(date), 'yyyy-MM-dd') : '';

export const fromDateInput = (value: string): Date | undefined => {
  if (!value) return undefined;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}
