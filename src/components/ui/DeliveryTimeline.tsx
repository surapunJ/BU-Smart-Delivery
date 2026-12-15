import React from 'react';
import { CheckCircle2, Clock, MapPin, User } from 'lucide-react';
import { DeliveryEvent, DeliveryState } from '../../types/delivery';
import { DELIVERY_STATUS_META } from '../../utils/deliveryLogic';

interface DeliveryTimelineProps {
  events: DeliveryEvent[];
}

export function DeliveryTimeline({ events }: DeliveryTimelineProps) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-4">ยังไม่มีประวัติเหตุการณ์ในข้อมูลตัวอย่างนี้</p>
    );
  }

  return (
    <ol className="relative space-y-6 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-px before:bg-slate-200">
      {events.map((event, index) => {
        const isLatest = index === events.length - 1;
        const meta = DELIVERY_STATUS_META[event.state];
        const isSuccess = event.state === DeliveryState.DELIVERED;
        const isIssue =
          event.state === DeliveryState.DELIVERY_FAILED ||
          event.state === DeliveryState.CANCELLED ||
          event.state === DeliveryState.RETURNED;

        const markerStyle = isSuccess
          ? 'bg-emerald-500 text-white border-emerald-200'
          : isIssue
            ? 'bg-red-500 text-white border-red-200'
            : isLatest
              ? 'bg-blue-600 text-white border-blue-200'
              : 'bg-white text-slate-500 border-slate-300';

        return (
          <li key={event.id} className="relative pl-10">
            <span
              className={`absolute left-0 top-0.5 w-8 h-8 rounded-full border-2 flex items-center justify-center shadow-xs ${markerStyle}`}
              aria-hidden="true"
            >
              {isSuccess ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Clock className="w-4 h-4" />
              )}
            </span>

            <div className="pb-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">{event.title}</h4>
                <time className="text-xs font-mono tabular-nums text-slate-500">
                  {event.timestamp}
                </time>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {event.actorName} · {event.actorRole}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {event.location}
                </span>
              </div>

              <p className="mt-1 text-xs text-slate-500">
                สถานะ: {meta.label}
                {event.remark ? ` — ${event.remark}` : ''}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
