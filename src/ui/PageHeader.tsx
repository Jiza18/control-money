import { useEffect, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/cn';

// Título grande de la página; al hacer scroll aparece una cabecera compacta con desenfoque
export function PageHeader({
  title,
  eyebrow,
  actions,
  compactActions,
  children,
}: {
  title: string;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  compactActions?: ReactNode;
  children?: ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 56);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <AnimatePresence>
        {scrolled && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-0 top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-xl backdrop-saturate-150 lg:left-[260px]"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            <div className="mx-auto flex h-12 max-w-5xl items-center justify-between gap-3 px-5 lg:px-10">
              <span className="truncate text-[15px] font-semibold tracking-tight">{title}</span>
              <div className="flex items-center gap-1">{compactActions ?? actions}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className={cn('flex flex-col gap-4 pb-5')}>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && <div className="mb-1 text-[13px] font-medium text-fg-3">{eyebrow}</div>}
            <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.035em] text-fg lg:text-[36px]">{title}</h1>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
        </div>
        {children}
      </header>
    </>
  );
}
