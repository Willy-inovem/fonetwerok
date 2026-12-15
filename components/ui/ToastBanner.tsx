'use client';

import { useEffect, useRef } from 'react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

type PopoverEl = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

export function ToastBanner({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const latestToastId = toasts[toasts.length - 1]?.id ?? null;

  useEffect(() => {
    const el = containerRef.current as PopoverEl | null;
    if (!el || typeof el.showPopover !== 'function') return;

    if (toasts.length > 0) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover?.();
        }
      } catch {
        // Abaikan jika belum terbuka
      }
      try {
        el.showPopover();
      } catch {
        // Abaikan jika tidak didukung
      }
    } else {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover?.();
        }
      } catch {
        // Abaikan
      }
    }
  }, [toasts.length, latestToastId]);

  if (toasts.length === 0) return null;

  return (
    <div
      ref={containerRef}
      popover="manual"
      aria-live="polite"
      className="toast-top-layer fixed bottom-4 right-4 z-50 flex max-w-md flex-col gap-2"
    >
      {toasts.map((t) => {
        const cls =
          t.type === 'success'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
            : t.type === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : 'border-sky-300 bg-sky-50 text-sky-950';

        return (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl ${cls}`}
          >
            <span className="font-medium leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}
