import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CustomCategory } from '../../db/config';
import { CATEGORIES_CHANGED_EVENT, getCustomCategories } from '../../db/categoriesService';
import { setCustomCategories } from '../../lib/categories';
import { DB_TYPE_CHANGED, useEvents } from '../../lib/events';

// Carga las categorías propias de la BD activa y las registra para categoryStyle/allCategories.
// El contenido espera a la primera carga para que los iconos salgan bien desde el principio.
const CategoriesContext = createContext<CustomCategory[]>([]);

export const useCustomCategories = () => useContext(CategoriesContext);

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<CustomCategory[]>([]);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const all = await getCustomCategories();
      setCustomCategories(all);
      setList(all);
    } catch (error) {
      console.error('Error loading categories:', error);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    load();
    // Si la BD tarda (nube lenta), no bloquea la app
    const timer = window.setTimeout(() => setReady(true), 1500);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEvents({ window: [CATEGORIES_CHANGED_EVENT, DB_TYPE_CHANGED] }, load);

  return <CategoriesContext.Provider value={list}>{ready ? children : null}</CategoriesContext.Provider>;
}
