'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { toApiError } from '@/lib/api';

type Tone = 'ok' | 'error' | 'info';

interface Toast {
  id: number;
  tone: Tone;
  title: string;
  detail?: string;
  link?: { href: string; label: string };
}

interface ToastApi {
  show: (toast: Omit<Toast, 'id'>) => void;
  ok: (title: string, detail?: string) => void;
  /** Show an API failure with its message and hint. */
  fail: (title: string, err: unknown) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { ...toast, id }]);
      setTimeout(() => dismiss(id), toast.tone === 'error' || toast.link ? 9000 : 3500);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      ok: (title, detail) => show({ tone: 'ok', title, detail }),
      fail: (title, err) => {
        const e = toApiError(err);
        show({ tone: 'error', title, detail: e.hint ? `${e.message} ${e.hint}` : e.message });
      },
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[340px] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg bg-ink px-3.5 py-3 text-[13px] text-white shadow-[0_14px_36px_-10px_rgba(21,23,28,0.6)]"
          >
            {t.tone === 'ok' ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#6fe0a8]" aria-hidden />
            ) : t.tone === 'error' ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#ff9c8a]" aria-hidden />
            ) : (
              <Info className="mt-0.5 size-4 shrink-0 text-[#9fb2ff]" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{t.title}</p>
              {t.detail ? <p className="mt-0.5 break-words text-white/70">{t.detail}</p> : null}
              {t.link ? (
                <a href={t.link.href} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium text-[#b9c6ff] underline underline-offset-2">
                  {t.link.label}
                </a>
              ) : null}
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="rounded p-0.5 text-white/60 hover:text-white">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
