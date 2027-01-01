import { House, PiggyBank, ReceiptText, Settings2, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: House },
  { to: '/expenses', label: 'Gastos', icon: ReceiptText },
  { to: '/savings', label: 'Ahorros', icon: PiggyBank },
  { to: '/configuration', label: 'Ajustes', icon: Settings2 },
];

export const isActive = (pathname: string, to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));
