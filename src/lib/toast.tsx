import { Toaster as Sonner, toast } from 'sonner';
import { useTheme } from './theme';

export function Toaster() {
  const { theme } = useTheme();
  return <Sonner theme={theme} position="bottom-right" richColors closeButton toastOptions={{ classNames: { toast: '!rounded-xl !border !shadow-pop !font-sans' } }} />;
}

export function useToast() {
  return {
    success: (t: string, b?: string) => toast.success(t, { description: b }),
    error: (e: unknown, fallback = 'Something went wrong') => toast.error(e instanceof Error ? e.message : typeof e === 'string' ? e : fallback),
    info: (t: string, b?: string) => toast.info(t, { description: b }),
    warn: (t: string, b?: string) => toast.warning(t, { description: b }),
    /** a toast with a button, e.g. "Open" on a new chat message */
    action: (t: string, b: string | undefined, label: string, onClick: () => void, id?: string) => toast(t, { id, description: b, action: { label, onClick } }),
  };
}
