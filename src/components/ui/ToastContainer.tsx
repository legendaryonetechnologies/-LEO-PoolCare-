import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';

export function ToastContainer() {
  const toasts = usePoolCareStore((s) => s.toasts);
  const dismiss = usePoolCareStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const icon =
          t.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : t.tone === 'error' ? (
            <XCircle className="h-4 w-4 text-rose-600" />
          ) : t.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          ) : (
            <Info className="h-4 w-4 text-sky-600" />
          );
        const border =
          t.tone === 'success'
            ? 'border-emerald-200 dark:border-emerald-900'
            : t.tone === 'error'
              ? 'border-rose-200 dark:border-rose-900'
              : t.tone === 'warning'
                ? 'border-amber-200 dark:border-amber-900'
                : 'border-sky-200 dark:border-sky-900';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 rounded-xl border bg-white p-3.5 shadow-lg dark:bg-slate-900 ${border}`}
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {t.title}
              </div>
              {t.description && (
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {t.description}
                </div>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
