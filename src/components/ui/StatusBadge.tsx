import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  PackageCheck,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import { DeliveryState } from '../../types/delivery';
import { DELIVERY_STATUS_META } from '../../utils/deliveryLogic';

interface StatusBadgeProps {
  status: DeliveryState;
  compact?: boolean;
}

const TONE_CLASSES: Record<'neutral' | 'blue' | 'amber' | 'green' | 'red', string> = {
  neutral: 'bg-slate-100/90 text-slate-700 border-slate-200/90',
  blue: 'bg-blue-50/90 text-blue-700 border-blue-200/90',
  amber: 'bg-amber-50/90 text-amber-800 border-amber-200/90',
  green: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/90',
  red: 'bg-red-50/90 text-red-700 border-red-200/90',
};

function renderStatusIcon(status: DeliveryState) {
  switch (status) {
    case DeliveryState.PENDING_DROP_OFF:
      return <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.RECEIVED_AT_HUB:
    case DeliveryState.READY_FOR_DELIVERY:
      return <PackageCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.SORTING:
      return <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.OUT_FOR_DELIVERY:
      return <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.DELIVERED:
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.DELIVERY_FAILED:
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.RETURNED:
      return <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case DeliveryState.CANCELLED:
      return <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const meta = DELIVERY_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${TONE_CLASSES[meta.tone]}`}
      title={meta.description}
    >
      {renderStatusIcon(status)}
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

interface DemoNoticeProps {
  title?: string;
  description: string;
  compact?: boolean;
  tone?: 'blue' | 'emerald' | 'amber';
  action?: React.ReactNode;
}

export function DemoNotice({
  title = 'ข้อมูลตัวอย่าง (DEMO) · โหมดดูตัวอย่าง',
  description,
  compact = false,
  tone = 'blue',
  action,
}: DemoNoticeProps) {
  const iconBoxClasses =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-600 border-amber-100'
        : 'bg-blue-50 text-blue-600 border-blue-100';

  const titleColorClass =
    tone === 'emerald'
      ? 'text-emerald-900'
      : tone === 'amber'
        ? 'text-amber-900'
        : 'text-blue-900';

  return (
    <div
      className={`glass-surface-subtle rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        compact ? 'px-4 py-3' : 'px-5 py-4'
      }`}
      role="note"
      aria-label="ประกาศสถานะระบบ"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${iconBoxClasses}`}
        >
          {tone === 'emerald' ? (
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          ) : tone === 'amber' ? (
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Info className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-xs font-semibold ${titleColorClass}`}>{title}</p>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
    </div>
  );
}
