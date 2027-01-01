import type { ReactNode } from 'react';
import { toast } from 'sonner';

// Misma API que antes (useToast().success/error/info/warning) sobre Sonner.
// El <Toaster /> se monta en el shell de la aplicación.
interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

const api: ToastContextValue = {
  success: (m) => toast.success(m),
  error: (m) => toast.error(m),
  info: (m) => toast.info(m),
  warning: (m) => toast.warning(m),
};

export function useToast(): ToastContextValue {
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
