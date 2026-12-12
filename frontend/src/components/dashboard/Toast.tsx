/**
 * Toast — pemberitahuan ringan di pojok kanan bawah.
 * Dipakai lewat hook useToast (disimpan di context DashboardApp,
 * supaya layar mana pun bisa memanggil toast.success/error).
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  push: (tone: ToastTone, message: string) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast harus dipakai di dalam ToastProvider");
  return ctx;
}

const ICON: Record<ToastTone, React.ReactNode> = {
  success: <CheckCircle2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />,
  error: <AlertTriangle className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />,
  info: <Info className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" />,
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const push = useCallback((tone: ToastTone, message: string) => {
    const id = nextId.current++;
    setItems((cur) => [...cur.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setItems((cur) => cur.filter((t) => t.id !== id));
    }, 4500);
  }, []);
  const api = useMemo<ToastApi>(
    () => ({
      push,
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m),
    }),
    [push],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 py-3 shadow-lg"
          >
            {ICON[t.tone]}
            <p className="min-w-0 flex-1 text-sm leading-relaxed text-[var(--dash-text)]">
              {t.message}
            </p>
            <button
              type="button"
              aria-label="Tutup pemberitahuan"
              onClick={() => setItems((cur) => cur.filter((x) => x.id !== t.id))}
              className="shrink-0 rounded-full p-1 text-[var(--dash-label)] hover:bg-[var(--dash-page)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
