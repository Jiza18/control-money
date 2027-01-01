import { useEffect } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster } from 'sonner';
import { initDB } from './db/config';
import { PrivacyProvider } from './contexts/PrivacyContext';
import { usePaymentReminders } from './hooks/usePaymentReminders';
import { ThemeProvider, useThemeMode } from './lib/theme';
import { ActionsProvider } from './features/shell/ActionsContext';
import { CategoriesProvider } from './features/categories/CategoriesProvider';
import Sidebar from './features/shell/Sidebar';
import TabBar from './features/shell/TabBar';

function AnimatedOutlet() {
  const location = useLocation();
  const outlet = useOutlet();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        {outlet}
      </motion.div>
    </AnimatePresence>
  );
}

function Shell() {
  const { resolved } = useThemeMode();
  usePaymentReminders();

  useEffect(() => {
    initDB().catch((error) => console.error('Error al inicializar la base de datos:', error));
  }, []);

  return (
    <CategoriesProvider>
      <ActionsProvider>
        <Sidebar />
        <main className="min-h-dvh lg:pl-[260px]">
          <div
            className="pb-tabbar mx-auto w-full max-w-5xl px-5 lg:px-10 lg:pb-16"
            style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)' }}
          >
            <AnimatedOutlet />
          </div>
        </main>
        <TabBar />
        <Toaster
          theme={resolved}
          position="bottom-center"
          offset={24}
          mobileOffset={{ bottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 22px)' }}
          toastOptions={{
            classNames: {
              toast: '!rounded-2xl !border !border-line !bg-card !text-fg !shadow-float !font-sans !text-[13.5px] !font-medium',
              description: '!text-fg-3',
            },
          }}
        />
      </ActionsProvider>
    </CategoriesProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <PrivacyProvider>
        <MotionConfig reducedMotion="user">
          <Shell />
        </MotionConfig>
      </PrivacyProvider>
    </ThemeProvider>
  );
}
