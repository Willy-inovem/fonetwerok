'use client';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastBanner({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex max-w-md flex-col gap-2"
    >
      {toasts.map((t) => {
        const cls =
          t.type === 'success'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : t.type === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-sky-300 bg-sky-50 text-sky-900';

        return (
          <div
            key={t.id}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${cls}`}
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
