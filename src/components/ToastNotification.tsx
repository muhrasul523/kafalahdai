import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/kafalah';

interface ToastNotificationProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastNotification: React.FC<ToastNotificationProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const tone =
          toast.type === 'success'
            ? {
                icon: <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />,
                border: 'border-emerald-200/90',
                title: 'text-emerald-950',
              }
            : toast.type === 'error'
              ? {
                  icon: <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />,
                  border: 'border-rose-200/90',
                  title: 'text-rose-950',
                }
              : toast.type === 'warning'
                ? {
                    icon: <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />,
                    border: 'border-amber-200/90',
                    title: 'text-amber-950',
                  }
                : {
                    icon: <Info className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />,
                    border: 'border-sky-200/90',
                    title: 'text-sky-950',
                  };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto glass-panel rounded-2xl p-4 border ${tone.border} flex items-start gap-3`}
          >
            {tone.icon}
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold leading-snug ${tone.title}`}>
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
