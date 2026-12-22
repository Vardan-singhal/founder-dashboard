'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { uid, cn } from '@/lib/utils';
const Ctx = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((type, message, opts = {}) => {
    const id = uid('t');
    setItems((l) => [...l.slice(-4), { id, type, message, ...opts }]);
    setTimeout(() => dismiss(id), opts.duration || (type === 'error' ? 6000 : 3500));
    return id;
  }, [dismiss]);
  const toast = useMemo(() => ({
    success: (m, o) => push('success', m, o),
    error: (m, o) => push('error', typeof m === 'string' ? m : m?.message || 'Something went wrong', o),
    info: (m, o) => push('info', m, o),
    dismiss,
  }), [push, dismiss]);
  const icons = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tones = {
    success: 'text-[var(--success)] bg-[color-mix(in_srgb,var(--success)_14%,transparent)]',
    error: 'text-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]',
    info: 'text-[var(--info)] bg-[color-mix(in_srgb,var(--info)_14%,transparent)]',
  };

  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="pointer-events-none fo-toast-stack fixed inset-x-0 bottom-24 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-5 sm:items-end">
        {items.map((t) => {
          const Icon = icons[t.type];
          return (
            <div key={t.id} role="status" className="fo-toast pointer-events-auto flex w-full max-w-md items-start gap-3 p-4 text-[var(--text)]">
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', tones[t.type])}><Icon className="h-4 w-4" strokeWidth={2} /></span>
              <div className="min-w-0 flex-1 break-words pt-0.5 text-[13px] leading-relaxed">{t.message}{t.action && <button onClick={() => { t.action.onClick(); dismiss(t.id); }} className="ml-2 font-bold text-[var(--link)] underline">{t.action.label}</button>}</div>
              <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-[var(--muted)] transition-opacity hover:opacity-70"><X className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
export const useToast = () => useContext(Ctx);
