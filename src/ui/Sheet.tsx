import { useEffect, useRef, type ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { useIsDesktop } from '../lib/useMediaQuery';
import { useKeyboardViewport } from '../lib/useKeyboardViewport';
import { cn } from '../lib/cn';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  // Cabecera propia (sustituye título/descripción)
  header?: ReactNode;
  // Altura completa en móvil (formularios largos)
  tall?: boolean;
  className?: string;
  bodyClassName?: string;
  dismissible?: boolean;
}

// Bottom sheet arrastrable en móvil; panel lateral en escritorio
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  header,
  tall,
  className,
  bodyClassName,
  dismissible = true,
}: SheetProps) {
  const desktop = useIsDesktop();
  const keyboard = useKeyboardViewport(open && !desktop);
  const contentRef = useRef<HTMLDivElement>(null);

  // Con el teclado abierto, el campo activo se mantiene a la vista dentro de la hoja
  useEffect(() => {
    if (!keyboard.open) return;
    const el = document.activeElement as HTMLElement | null;
    if (el && contentRef.current?.contains(el)) el.scrollIntoView({ block: 'nearest' });
  }, [keyboard.open, keyboard.height]);

  // La hoja se coloca justo encima del teclado y no crece más que lo que queda visible
  const keyboardStyle = keyboard.open
    ? {
        bottom: keyboard.inset,
        ...(tall
          ? { height: `calc(${keyboard.height}px - env(safe-area-inset-top) - 8px)` }
          : { maxHeight: `calc(${keyboard.height}px - env(safe-area-inset-top) - 8px)` }),
      }
    : undefined;

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(o) => !o && onClose()}
      direction={desktop ? 'right' : 'bottom'}
      dismissible={dismissible}
      // El teclado lo gestiona useKeyboardViewport: la recolocación de vaul no tiene en cuenta que iOS
      // también desplaza la página y la hoja acababa demasiado arriba
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px]" />
        <Drawer.Content
          ref={contentRef}
          style={keyboardStyle}
          className={cn(
            'fixed z-50 flex flex-col bg-card text-fg outline-none',
            desktop
              ? 'top-3 right-3 bottom-3 w-[460px] max-w-[calc(100vw-24px)] rounded-[28px] border border-line shadow-float'
              : cn(
                  'inset-x-0 bottom-0 max-h-[94dvh] rounded-t-[28px] border-t border-line',
                  tall && 'h-[94dvh]'
                ),
            className
          )}
        >
          {!desktop && (
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="h-1.5 w-10 rounded-full bg-line-strong" aria-hidden />
            </div>
          )}

          {header ?? (
            <div className={cn('flex items-start gap-3 px-5 pb-3', desktop ? 'pt-5' : 'pt-2')}>
              <div className="min-w-0 flex-1">
                <Drawer.Title className="text-[20px] font-semibold tracking-tight text-fg">{title}</Drawer.Title>
                {description ? (
                  <Drawer.Description className="mt-0.5 text-[13.5px] leading-snug text-fg-3">
                    {description}
                  </Drawer.Description>
                ) : (
                  <Drawer.Description className="sr-only">{typeof title === 'string' ? title : ''}</Drawer.Description>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="-mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-card-2 text-fg-2 transition hover:bg-card-3 hover:text-fg active:scale-90"
              >
                <X className="size-[18px]" />
              </button>
            </div>
          )}

          <div
            className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5', bodyClassName)}
            style={!footer ? { paddingBottom: keyboard.open ? 20 : 'calc(env(safe-area-inset-bottom) + 20px)' } : undefined}
          >
            {children}
          </div>

          {footer && (
            <div
              className="border-t border-line bg-card px-5 pt-3"
              style={{ paddingBottom: keyboard.open ? 12 : 'calc(env(safe-area-inset-bottom) + 12px)' }}
            >
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// Título accesible para sheets con cabecera propia
export const SheetTitle = Drawer.Title;
export const SheetDescription = Drawer.Description;
