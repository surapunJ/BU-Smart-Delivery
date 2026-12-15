import React from 'react';

interface SummaryMetricProps {
  label: string;
  value: number;
  helperText: string;
  icon: React.ReactNode;
  accentTone?: 'blue' | 'amber' | 'green' | 'orange';
}

const ACCENT_BG: Record<'blue' | 'amber' | 'green' | 'orange', string> = {
  blue: 'bg-blue-50 text-blue-600 border-blue-100',
  amber: 'bg-amber-50 text-amber-600 border-amber-100',
  green: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  orange: 'bg-orange-50 text-orange-600 border-orange-100',
};

export function SummaryMetric({
  label,
  value,
  helperText,
  icon,
  accentTone = 'blue',
}: SummaryMetricProps) {
  return (
    <div className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
            {value}
          </p>
        </div>
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${ACCENT_BG[accentTone]}`}
        >
          {icon}
        </div>
      </div>
      <div className="pt-2.5 border-t border-slate-200/60 flex items-center justify-between text-xs text-slate-500">
        <span>{helperText}</span>
        <span className="font-mono text-[11px] text-slate-400">DEMO</span>
      </div>
    </div>
  );
}
