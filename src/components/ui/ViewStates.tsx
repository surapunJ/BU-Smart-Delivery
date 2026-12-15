import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { GlassButton } from './GlassButton';

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="glass-surface rounded-2xl p-5 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดข้อมูลตัวอย่าง"
    >
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200/70">
        <div className="h-4 w-44 bg-slate-200/80 rounded-lg animate-pulse" />
        <div className="h-4 w-24 bg-slate-200/70 rounded-lg animate-pulse" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-2">
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/3 bg-slate-200/80 rounded-lg animate-pulse" />
            <div className="h-3 w-2/3 bg-slate-200/60 rounded-lg animate-pulse" />
          </div>
          <div className="h-6 w-24 bg-slate-200/75 rounded-lg animate-pulse shrink-0" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="glass-surface rounded-2xl px-6 py-12 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 border border-slate-200/80 flex items-center justify-center mb-4">
        <Inbox className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-600 mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <GlassButton variant="secondary" onClick={onAction}>
            {actionLabel}
          </GlassButton>
        </div>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'เกิดข้อผิดพลาดในการแสดงผล (ตัวอย่าง)',
  description,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      className="glass-surface rounded-2xl px-6 py-10 text-center flex flex-col items-center justify-center border border-red-200/80"
      role="alert"
    >
      <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mb-4">
        <AlertCircle className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-600 mt-1.5 max-w-md leading-relaxed">{description}</p>
      {onRetry && (
        <div className="mt-5">
          <GlassButton
            variant="secondary"
            onClick={onRetry}
            icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
          >
            ลองโหลดข้อมูลตัวอย่างอีกครั้ง
          </GlassButton>
        </div>
      )}
    </div>
  );
}
