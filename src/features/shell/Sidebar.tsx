import { motion } from 'motion/react';
import { Eye, EyeOff, Moon, Plus, Sun } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV, isActive } from './nav';
import { useActions } from './ActionsContext';
import LogoMark from './LogoMark';
import DatabaseStatus from '../settings/DatabaseStatus';
import { usePrivacy } from '../../contexts/PrivacyContext';
import { useThemeMode } from '../../lib/theme';
import { Button, IconButton } from '../../ui';
import { cn } from '../../lib/cn';

// Navegación lateral en escritorio
export default function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { openQuickAdd } = useActions();
  const { privacyMode, togglePrivacy } = usePrivacy();
  const { resolved, toggle } = useThemeMode();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-line bg-bg-elev px-4 py-6 lg:flex">
      <div className="flex items-center gap-2.5 px-2">
        <LogoMark size={32} />
        <div>
          <div className="text-[15px] font-bold tracking-tight">Control Money</div>
          <div className="text-[12px] text-fg-3">Finanzas personales</div>
        </div>
      </div>

      <Button className="mt-7" block icon={<Plus />} onClick={openQuickAdd}>
        Añadir
      </Button>

      <nav className="mt-6 flex flex-col gap-1" aria-label="Secciones">
        {NAV.map((item) => {
          const active = isActive(pathname, item.to);
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-11 items-center gap-3 rounded-2xl px-3.5 text-[14.5px] font-semibold transition-colors',
                active ? 'text-fg' : 'text-fg-3 hover:bg-card-2/70 hover:text-fg-2'
              )}
            >
              {active && (
                <motion.span
                  layoutId="side-indicator"
                  className="absolute inset-0 rounded-2xl bg-card shadow-card ring-1 ring-line"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              <item.icon className="relative size-[19px]" strokeWidth={active ? 2.3 : 2} />
              <span className="relative">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        <DatabaseStatus compact />
        <div className="flex items-center gap-1">
          <IconButton label={privacyMode ? 'Mostrar importes' : 'Ocultar importes'} onClick={togglePrivacy}>
            {privacyMode ? <EyeOff /> : <Eye />}
          </IconButton>
          <IconButton label={resolved === 'dark' ? 'Modo claro' : 'Modo oscuro'} onClick={toggle}>
            {resolved === 'dark' ? <Sun /> : <Moon />}
          </IconButton>
        </div>
      </div>
    </aside>
  );
}
