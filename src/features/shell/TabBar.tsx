import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV, isActive, type NavItem } from './nav';
import { useActions } from './ActionsContext';
import { cn } from '../../lib/cn';
import { tap } from '../../lib/haptics';

function Tab({ item, active }: { item: NavItem; active: boolean }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        if (active) window.scrollTo({ top: 0, behavior: 'smooth' });
        else {
          tap(5);
          navigate(item.to);
        }
      }}
      aria-current={active ? 'page' : undefined}
      className="relative flex h-full flex-1 flex-col items-center justify-center gap-[3px]"
    >
      {active && (
        <motion.span
          layoutId="tab-indicator"
          className="absolute top-1.5 h-[30px] w-12 rounded-full bg-fg/[0.07] dark:bg-white/[0.09]"
          transition={{ type: 'spring', stiffness: 520, damping: 40 }}
        />
      )}
      <item.icon
        className={cn('relative size-[22px] transition-colors', active ? 'text-fg' : 'text-fg-3')}
        strokeWidth={active ? 2.3 : 1.9}
      />
      <span className={cn('relative text-[10.5px] font-semibold tracking-tight transition-colors', active ? 'text-fg' : 'text-fg-3')}>
        {item.label}
      </span>
    </button>
  );
}

// Barra de pestañas flotante (móvil y tablet) con el botón central de añadir
export default function TabBar() {
  const { pathname } = useLocation();
  const { openQuickAdd } = useActions();
  const [a, b, c, d] = NAV;

  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 px-3 lg:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}
    >
      <div className="mx-auto flex h-[var(--tabbar-h)] max-w-md items-stretch rounded-[28px] border border-line bg-card/85 px-1.5 shadow-float backdrop-blur-2xl backdrop-saturate-150">
        <Tab item={a} active={isActive(pathname, a.to)} />
        <Tab item={b} active={isActive(pathname, b.to)} />
        <div className="flex w-[72px] shrink-0 items-center justify-center">
          <motion.button
            type="button"
            aria-label="Añadir"
            whileTap={{ scale: 0.88, rotate: 90 }}
            transition={{ type: 'spring', stiffness: 600, damping: 30 }}
            onClick={() => {
              tap(10);
              openQuickAdd();
            }}
            className="flex size-[54px] items-center justify-center rounded-[20px] bg-accent text-accent-fg shadow-[0_8px_24px_-6px_rgb(150_200_40/0.65),inset_0_1px_0_rgb(255_255_255/0.5)]"
          >
            <Plus className="size-7" strokeWidth={2.6} />
          </motion.button>
        </div>
        <Tab item={c} active={isActive(pathname, c.to)} />
        <Tab item={d} active={isActive(pathname, d.to)} />
      </div>
    </nav>
  );
}
