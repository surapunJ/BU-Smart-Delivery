import React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { ToastItem, ToastTone } from '../../types/delivery';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TONE_ICON: Record<ToastTone, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />,
  error: <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />,
  warning: <TriangleAlert className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />,
  info: <Info className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />,
};

const TONE_BORDER: Record<ToastTone, string> = {
  success: 'border-emerald-200/90',
  error: 'border-red-200/90',
  warning: 'border-amber-200/90',
  info: 'border-blue-200/90',
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
      aria-label="การแจ้งเตือนระบบ"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto glass-surface rounded-2xl px-4 py-3.5 border ${TONE_BORDER[toast.tone]} flex items-start gap-3`}
        >
          <div className="mt-0.5">{TONE_ICON[toast.tone]}</div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="ปิดการแจ้งเตือน"
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-900/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
