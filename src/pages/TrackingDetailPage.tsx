import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  FileUp,
  PenTool,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { fetchDeliveryEvents } from '../services/firestoreDeliveryService';
import { DeliveryEvent, DeliveryRecord, DeliveryState } from '../types/delivery';
import { ITEM_TYPE_LABEL } from '../utils/deliveryLogic';
import { DeliveryTimeline } from '../components/ui/DeliveryTimeline';
import { SearchBar, SelectField } from '../components/ui/FormControls';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice, StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/ViewStates';

interface TrackingDetailPageProps {
  deliveries: DeliveryRecord[];
  selectedTrackingNo: string;
  isLiveMode: boolean;
  isStaffOrAdmin: boolean;
  currentUid?: string;
  eventRefreshToken?: number;
  onSelectTrackingNo: (trackingNo: string) => void;
  onOpenStatusModal: (delivery: DeliveryRecord) => void;
  onBackToDeliveries: () => void;
  onShowUnavailableToast: (featureName: string) => void;
}

export function TrackingDetailPage({
  deliveries,
  selectedTrackingNo,
  isLiveMode,
  isStaffOrAdmin,
  currentUid,
  eventRefreshToken = 0,
  onSelectTrackingNo,
  onOpenStatusModal,
  onBackToDeliveries,
  onShowUnavailableToast,
}: TrackingDetailPageProps) {
  const [lookupInput, setLookupInput] = useState(selectedTrackingNo);
  const [liveEvents, setLiveEvents] = useState<DeliveryEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const activeDelivery = deliveries.find(
    (d) => d.trackingNo.toLowerCase() === selectedTrackingNo.trim().toLowerCase()
  );

  useEffect(() => {
    setLookupInput(selectedTrackingNo);
  }, [selectedTrackingNo]);

  useEffect(() => {
    if (!isLiveMode || !activeDelivery) {
      setLiveEvents([]);
      setLoadingEvents(false);
      setEventsError(null);
      return;
    }

    let cancelled = false;
    setLoadingEvents(true);
    setEventsError(null);

    fetchDeliveryEvents(activeDelivery.id)
      .then((events) => {
        if (!cancelled) {
          setLiveEvents(events);
          setLoadingEvents(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setEventsError(err instanceof Error ? err.message : 'ไม่สามารถโหลดประวัติเหตุการณ์ได้');
          setLoadingEvents(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLiveMode, activeDelivery?.id, activeDelivery?.status, eventRefreshToken]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSelectTrackingNo(lookupInput.trim());
  };

  const displayedEvents = isLiveMode ? liveEvents : activeDelivery?.events ?? [];
  const canUpdateStatus =
    !isLiveMode ||
    isStaffOrAdmin ||
    (Boolean(activeDelivery) &&
      activeDelivery?.senderUid === currentUid &&
      activeDelivery?.status === DeliveryState.PENDING_DROP_OFF);

  return (
    <div className="space-y-5">
      <DemoNotice
        compact
        tone={isLiveMode ? 'emerald' : 'blue'}
        title={
          isLiveMode
            ? 'Cloud Firestore (Live) — ติดตามสถานะและประวัติเหตุการณ์'
            : 'ข้อมูลตัวอย่าง (DEMO) — หน้าติดตามสถานะผ่าน Central Hub'
        }
        description={
          isLiveMode
            ? 'ประวัติเส้นทางด้านล่างดึงจากคอลเลกชันย่อย events ใน Cloud Firestore แบบเรียลไทม์'
            : 'Timeline และเลข Tracking ด้านล่างเป็นข้อมูลตัวอย่าง เข้าสู่ระบบ Google เพื่อดูข้อมูลจริงจาก Firestore'
        }
      />

      {/* Tracking Lookup & Switcher */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end gap-4">
        <form onSubmit={handleLookupSubmit} className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <SearchBar
              value={lookupInput}
              onChange={setLookupInput}
              placeholder="ระบุเลขติดตาม เช่น BU-DEMO-8492 หรือ BU-XXX-1234"
              label="ค้นหาเลข Tracking"
            />
          </div>
          <GlassButton type="submit" variant="blue" size="md">
            ค้นหา Tracking
          </GlassButton>
        </form>

        <div className="w-full lg:w-72 shrink-0">
          <SelectField
            label={isLiveMode ? 'เลือกจากรายการใน Firestore' : 'เลือกจากรายการตัวอย่าง'}
            value={activeDelivery?.trackingNo ?? ''}
            onChange={(e) => {
              const nextNo = e.target.value;
              setLookupInput(nextNo);
              onSelectTrackingNo(nextNo);
            }}
            options={[
              ...(!activeDelivery ? [{ value: '', label: '-- เลือกรายการ --' }] : []),
              ...deliveries.map((d) => ({
                value: d.trackingNo,
                label: `${d.trackingNo} · ${d.description.slice(0, 24)}...`,
              })),
            ]}
          />
        </div>
      </div>

      {!activeDelivery ? (
        <EmptyState
          title={`ไม่พบเลขติดตาม "${selectedTrackingNo || '-'}"`}
          description={
            isLiveMode
              ? 'ตรวจสอบรหัสติดตามอีกครั้ง หรือเลือกรายการที่มีสิทธิ์เข้าถึงจากเมนูด้านบน'
              : 'ตรวจสอบความถูกต้องของรหัสติดตาม หรือเลือกจากรายการตัวอย่างด้านบน'
          }
          actionLabel={deliveries[0] ? `ดูรายการแรก (${deliveries[0].trackingNo})` : 'กลับหน้ารายการ'}
          onAction={() => {
            if (deliveries[0]) {
              setLookupInput(deliveries[0].trackingNo);
              onSelectTrackingNo(deliveries[0].trackingNo);
            } else {
              onBackToDeliveries();
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Summary & QR Preview */}
          <div className="lg:col-span-5 space-y-5">
            <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
                <div>
                  <p className="text-xs text-slate-500">
                    {isLiveMode ? 'เลขติดตามพัสดุ/เอกสาร' : 'เลขติดตามพัสดุ/เอกสาร (DEMO)'}
                  </p>
                  <h2 className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {activeDelivery.trackingNo}
                  </h2>
                </div>
                <StatusBadge status={activeDelivery.status} />
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">รายละเอียดสิ่งของ</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {activeDelivery.description}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ประเภท: {ITEM_TYPE_LABEL[activeDelivery.itemType]}
                    {activeDelivery.urgent ? ' · รายการเร่งด่วน' : ''}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/60">
                  <div>
                    <p className="text-xs text-slate-500">ผู้ส่ง</p>
                    <p className="font-medium text-slate-900 mt-0.5">{activeDelivery.senderName}</p>
                    <p className="text-xs text-slate-600">{activeDelivery.originDepartment}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">ผู้รับปลายทาง</p>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {activeDelivery.recipientName}
                    </p>
                    <p className="text-xs text-slate-600">
                      {activeDelivery.destinationDepartment}
                    </p>
                  </div>
                </div>

                {activeDelivery.note && (
                  <div className="pt-2 border-t border-slate-200/60 text-xs text-slate-600">
                    <span className="text-slate-400">หมายเหตุ:</span> {activeDelivery.note}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>สร้างเมื่อ: {activeDelivery.createdAt}</span>
                  <span>อัปเดต: {activeDelivery.updatedAt}</span>
                </div>
              </div>

              {/* QR Preview Placeholder */}
              <div className="glass-surface-subtle rounded-2xl p-4 flex items-center gap-4">
                <div
                  className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-700"
                  aria-label="ภาพตัวอย่าง QR Code"
                >
                  <QrCode className="w-10 h-10 stroke-[1.5]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    ป้ายกำกับ QR Code (รหัส {activeDelivery.trackingNo})
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    พร้อมรองรับการสแกนรับเข้า/ส่งมอบที่ Central Hub ในเฟสถัดไป
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-2 space-y-2.5 border-t border-slate-200/70">
                <div className="flex flex-wrap gap-2">
                  {canUpdateStatus && (
                    <GlassButton
                      variant="blue"
                      size="sm"
                      onClick={() => onOpenStatusModal(activeDelivery)}
                      icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      {isLiveMode
                        ? isStaffOrAdmin
                          ? 'อัปเดตสถานะ'
                          : 'ยกเลิกรายการ'
                        : 'จำลองอัปเดตสถานะ'}
                    </GlassButton>
                  )}
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    onClick={onBackToDeliveries}
                    icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    กลับหน้ารายการ
                  </GlassButton>
                </div>

                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-400">
                    ส่วนเสริมในเฟสถัดไป (Integration Preview)
                  </p>
                  <div className="divide-y divide-slate-200/60 rounded-2xl border border-slate-200/80 bg-white/50 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onShowUnavailableToast('แนบไฟล์เอกสาร/ภาพ (Google Drive)')}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-white/80 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span>แนบไฟล์เอกสาร/ภาพ</span>
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">ยังไม่เปิดใช้งาน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onShowUnavailableToast('ลงลายเซ็นรับมอบอิเล็กทรอนิกส์')}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-white/80 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <PenTool className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span>ลงลายเซ็นรับมอบอิเล็กทรอนิกส์</span>
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">ยังไม่เปิดใช้งาน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onShowUnavailableToast('แจ้งเตือนผ่าน LINE Messaging API')}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-white/80 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <BellOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span>ส่งแจ้งเตือน LINE</span>
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">ยังไม่เปิดใช้งาน</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Vertical Timeline */}
          <div className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/70">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  ประวัติเส้นทางผ่าน Central Hub
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  แสดงลำดับขั้นตอนตั้งแต่สร้างรายการ รับเข้า คัดแยก และส่งมอบปลายทาง
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {displayedEvents.length} เหตุการณ์
              </span>
            </div>

            {loadingEvents ? (
              <LoadingSkeleton rows={3} />
            ) : eventsError ? (
              <ErrorState
                description="ไม่สามารถโหลดประวัติเหตุการณ์จาก Firestore ได้ในขณะนี้"
                onRetry={() => {
                  setEventsError(null);
                  setLoadingEvents(true);
                  fetchDeliveryEvents(activeDelivery.id)
                    .then((evs) => {
                      setLiveEvents(evs);
                      setLoadingEvents(false);
                    })
                    .catch((e) => {
                      setEventsError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด');
                      setLoadingEvents(false);
                    });
                }}
              />
            ) : (
              <DeliveryTimeline events={displayedEvents} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
