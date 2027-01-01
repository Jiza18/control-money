import { motion } from 'motion/react';
import { ChevronRight, PenLine, ScanLine, Target } from 'lucide-react';
import { Sheet } from '../../ui';

interface Props {
  open: boolean;
  onClose: () => void;
  onManual: () => void;
  onScan: () => void;
  onGoal: () => void;
}

export default function QuickAddSheet({ open, onClose, onManual, onScan, onGoal }: Props) {
  const items = [
    {
      key: 'manual',
      icon: PenLine,
      title: 'Nuevo gasto',
      text: 'Puntual o recurrente, en segundos',
      bg: 'var(--accent)',
      fg: 'var(--accent-fg)',
      onClick: onManual,
    },
    {
      key: 'scan',
      icon: ScanLine,
      title: 'Escanear ticket',
      text: 'Haz una foto y la IA rellena el gasto',
      bg: '#F59E0B',
      fg: '#1a1204',
      // Síncrono: la cámara tiene que abrirse dentro del mismo gesto del usuario (iOS)
      onClick: onScan,
    },
    {
      key: 'goal',
      icon: Target,
      title: 'Nueva meta de ahorro',
      text: 'Un objetivo con aporte mensual o fecha',
      bg: '#22C55E',
      fg: '#04150a',
      onClick: onGoal,
    },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="¿Qué quieres añadir?">
      <div className="flex flex-col gap-2.5 pt-1">
        {items.map((item, i) => (
          <motion.button
            key={item.key}
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 * i, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            whileTap={{ scale: 0.98 }}
            onClick={item.onClick}
            className="flex items-center gap-4 rounded-[22px] border border-line bg-card-2/50 p-3.5 text-left transition-colors hover:bg-card-2"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: item.bg, color: item.fg }}>
              <item.icon className="size-[22px]" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-semibold text-fg">{item.title}</span>
              <span className="mt-0.5 block text-[13px] text-fg-3">{item.text}</span>
            </span>
            <ChevronRight className="size-5 text-fg-3" />
          </motion.button>
        ))}
      </div>
    </Sheet>
  );
}
