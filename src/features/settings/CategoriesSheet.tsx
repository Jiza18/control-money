import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, Lock, Plus } from 'lucide-react';
import type { CustomCategory } from '../../db/config';
import { countExpensesIn, createCategory, deleteCategory, updateCategory } from '../../db/categoriesService';
import { CATEGORIES, CATEGORY_COLORS, CATEGORY_ICONS, categoryShortLabel, tint } from '../../lib/categories';
import { useCustomCategories } from '../categories/CategoriesProvider';
import { Button, CategoryIcon, ConfirmSheet, Field, Sheet, TextInput } from '../../ui';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/cn';

type Draft = { id?: number; name: string; icon: string; color: string };
const emptyDraft = (): Draft => ({ name: '', icon: 'cart', color: CATEGORY_COLORS[0] });

// Categorías de serie (fijas) y propias (crear, editar y borrar)
export default function CategoriesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const custom = useCustomCategories();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<{ category: CustomCategory; count: number } | null>(null);

  useEffect(() => {
    if (!open) setDraft(null);
  }, [open]);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      if (draft.id != null) {
        await updateCategory({ ...(custom.find((c) => c.id === draft.id) as CustomCategory), name: draft.name, icon: draft.icon, color: draft.color });
        toast.success('Categoría actualizada');
      } else {
        await createCategory(draft);
        toast.success(`Categoría «${draft.name.trim()}» creada`);
      }
      setDraft(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar la categoría');
    } finally {
      setSaving(false);
    }
  };

  const askDelete = async (category: CustomCategory) => {
    setToDelete({ category, count: await countExpensesIn(category.name) });
  };

  const PreviewIcon = draft ? CATEGORY_ICONS[draft.icon] : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall={draft !== null}
      title={draft ? (draft.id != null ? 'Editar categoría' : 'Nueva categoría') : 'Categorías'}
      description={draft ? undefined : 'Crea las tuyas con su icono y color. Salen al apuntar gastos, en presupuestos y al escanear tickets.'}
      footer={
        draft ? (
          <div className="grid grid-cols-[auto_1fr] gap-2.5">
            <Button variant="secondary" size="lg" icon={<ChevronLeft />} onClick={() => setDraft(null)}>
              Volver
            </Button>
            <Button size="lg" loading={saving} onClick={save}>
              {draft.id != null ? 'Guardar cambios' : 'Crear categoría'}
            </Button>
          </div>
        ) : (
          <Button size="lg" block icon={<Plus />} onClick={() => setDraft(emptyDraft())}>
            Nueva categoría
          </Button>
        )
      }
    >
      {draft && PreviewIcon ? (
        <div className="flex flex-col gap-6 pt-1">
          <div className="flex flex-col items-center gap-2">
            <span className="flex size-16 items-center justify-center rounded-[22px]" style={{ background: tint(draft.color, 0.16), color: draft.color }}>
              <PreviewIcon className="size-8" strokeWidth={2.1} />
            </span>
            <span className="text-[15px] font-semibold">{draft.name.trim() || 'Nombre'}</span>
          </div>

          <Field label="Nombre" htmlFor="cat-name">
            <TextInput id="cat-name" maxLength={24} placeholder="Mascota, gimnasio, regalos…" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>

          <Field label="Color">
            <div className="flex flex-wrap gap-2.5">
              {CATEGORY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={draft.color === c}
                  onClick={() => setDraft({ ...draft, color: c })}
                  className={cn('size-9 rounded-full transition-transform active:scale-90', draft.color === c && 'ring-2 ring-fg ring-offset-2 ring-offset-card')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </Field>

          <Field label="Icono">
            <div className="grid grid-cols-6 gap-2">
              {Object.entries(CATEGORY_ICONS).map(([key, Icon]) => {
                const selected = draft.icon === key;
                return (
                  <motion.button
                    key={key}
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    aria-label={`Icono ${key}`}
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, icon: key })}
                    className="flex aspect-square items-center justify-center rounded-2xl border border-line transition-colors"
                    style={selected ? { background: draft.color, color: '#fff', borderColor: 'transparent' } : { color: 'var(--fg-2)' }}
                  >
                    <Icon className="size-5" strokeWidth={2.1} />
                  </motion.button>
                );
              })}
            </div>
          </Field>
        </div>
      ) : (
        <div className="flex flex-col gap-5 pt-1">
          <div className="flex flex-col gap-2">
            <h3 className="px-1 text-[12.5px] font-semibold tracking-wide text-fg-3 uppercase">Tuyas</h3>
            {custom.length === 0 ? (
              <p className="rounded-[20px] bg-card-2 px-4 py-3.5 text-[13.5px] text-fg-3">Aún no has creado ninguna.</p>
            ) : (
              <div className="card divide-y divide-line overflow-hidden">
                {custom.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                    <CategoryIcon category={c.name} size={36} />
                    <button type="button" onClick={() => setDraft({ id: c.id, name: c.name, icon: c.icon, color: c.color })} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-[15px] font-medium">{c.name}</span>
                      <span className="block text-[12px] text-fg-3">Toca para editar</span>
                    </button>
                    <Button variant="danger-soft" size="sm" onClick={() => askDelete(c)}>
                      Borrar
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="px-1 text-[12.5px] font-semibold tracking-wide text-fg-3 uppercase">De serie</h3>
            <div className="card divide-y divide-line overflow-hidden">
              {CATEGORIES.map((c) => (
                <div key={c} className="flex items-center gap-3 px-4 py-2.5">
                  <CategoryIcon category={c} size={36} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{categoryShortLabel(c)}</span>
                  <Lock className="size-4 text-fg-3" aria-label="No se puede cambiar" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmSheet
        open={toDelete !== null}
        title={`Borrar «${toDelete?.category.name ?? ''}»`}
        description={
          toDelete?.count
            ? `${toDelete.count} ${toDelete.count === 1 ? 'gasto pasará' : 'gastos pasarán'} a «Otros» y se quitará su presupuesto.`
            : 'No hay gastos con esta categoría.'
        }
        confirmLabel="Borrar"
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await deleteCategory(toDelete.category);
            toast.success('Categoría borrada');
          } catch {
            toast.error('No se pudo borrar la categoría');
          }
          setToDelete(null);
        }}
      />
    </Sheet>
  );
}
