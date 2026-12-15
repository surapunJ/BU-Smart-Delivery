import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  LogIn,
  Package,
  Plus,
  Truck,
} from 'lucide-react';
import { DeliveryRecord, DeliveryState } from '../types/delivery';
import {
  computeDashboardSummary,
  DELIVERY_STATUS_META,
  ITEM_TYPE_LABEL,
} from '../utils/deliveryLogic';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice, StatusBadge } from '../components/ui/StatusBadge';
import { SummaryMetric } from '../components/ui/SummaryMetric';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/ViewStates';

interface DashboardPageProps {
  deliveries: DeliveryRecord[];
  isLiveMode: boolean;
  isAdmin: boolean;
  loadingDeliveries?: boolean;
  seedingSamples?: boolean;
  onSignIn: () => void;
  onSeedSampleDeliveries?: () => void;
  onOpenCreateModal: () => void;
  onSelectTracking: (trackingNo: string) => void;
  onGoToDeliveries: (statusFilter?: DeliveryState | 'ALL') => void;
  onGoToHub: () => void;
}

type PreviewState = 'normal' | 'loading' | 'empty' | 'error';

export function DashboardPage({
  deliveries,
  isLiveMode,
  isAdmin,
  loadingDeliveries = false,
  seedingSamples = false,
  onSignIn,
  onSeedSampleDeliveries,
  onOpenCreateModal,
  onSelectTracking,
  onGoToDeliveries,
  onGoToHub,
}: DashboardPageProps) {
  const [previewState, setPreviewState] = useState<PreviewState>('normal');
  const summary = computeDashboardSummary(deliveries);

  const stageCounts: { state: DeliveryState; count: number }[] = [
    {
      state: DeliveryState.PENDING_DROP_OFF,
      count: deliveries.filter((d) => d.status === DeliveryState.PENDING_DROP_OFF).length,
    },
    {
      state: DeliveryState.RECEIVED_AT_HUB,
      count: deliveries.filter((d) => d.status === DeliveryState.RECEIVED_AT_HUB).length,
    },
    {
      state: DeliveryState.SORTING,
      count: deliveries.filter((d) => d.status === DeliveryState.SORTING).length,
    },
    {
      state: DeliveryState.READY_FOR_DELIVERY,
      count: deliveries.filter((d) => d.status === DeliveryState.READY_FOR_DELIVERY).length,
    },
    {
      state: DeliveryState.OUT_FOR_DELIVERY,
      count: deliveries.filter((d) => d.status === DeliveryState.OUT_FOR_DELIVERY).length,
    },
    {
      state: DeliveryState.DELIVERED,
      count: deliveries.filter((d) => d.status === DeliveryState.DELIVERED).length,
    },
    {
      state: DeliveryState.DELIVERY_FAILED,
      count: deliveries.filter(
        (d) =>
          d.status === DeliveryState.DELIVERY_FAILED ||
          d.status === DeliveryState.RETURNED ||
          d.status === DeliveryState.CANCELLED
      ).length,
    },
  ];

  const recentDeliveries = deliveries.slice(0, 5);
  const effectiveState: PreviewState =
    isLiveMode && loadingDeliveries && deliveries.length === 0 ? 'loading' : previewState;

  return (
    <div className="space-y-6">
      {isLiveMode ? (
        <DemoNotice
          tone="emerald"
          title="เชื่อมต่อ Cloud Firestore แบบเรียลไทม์แล้ว"
          description="ข้อมูลที่แสดงด้านล่างถูกซิงค์จากฐานข้อมูล Cloud Firestore ตามสิทธิ์บัญชี Google ของคุณ"
          action={
            isAdmin && deliveries.length === 0 && onSeedSampleDeliveries ? (
              <GlassButton
                variant="secondary"
                size="sm"
                disabled={seedingSamples}
                onClick={onSeedSampleDeliveries}
                icon={<Database className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />}
              >
                {seedingSamples ? 'กำลังนำเข้า...' : 'สร้างรายการทดสอบเริ่มต้น'}
              </GlassButton>
            ) : undefined
          }
        />
      ) : (
        <DemoNotice
          title="ข้อมูลตัวอย่าง (DEMO) — ยังไม่ได้เข้าสู่ระบบ"
          description="ตัวเลขและรายการทั้งหมดเป็นข้อมูลจำลองบนหน้าจอ กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อเชื่อมต่อและบันทึกข้อมูลจริงลง Cloud Firestore"
          action={
            <GlassButton
              variant="blue"
              size="sm"
              onClick={onSignIn}
              icon={<LogIn className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              เข้าสู่ระบบ Google
            </GlassButton>
          }
        />
      )}

      {/* Summary Metrics */}
      <section aria-label="สรุปภาพรวมการจัดส่ง">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SummaryMetric
            label={isLiveMode ? 'รายการจัดส่งทั้งหมด' : 'รายการทั้งหมด (ตัวอย่าง)'}
            value={summary.totalDemoItems}
            helperText={isLiveMode ? 'ข้อมูลในสิทธิ์การเข้าถึงของคุณ' : 'รวมทุกสถานะในชุดข้อมูลจำลอง'}
            icon={<Package className="w-5 h-5" aria-hidden="true" />}
            accentTone="orange"
          />
          <SummaryMetric
            label="อยู่ระหว่างจัดการที่ Hub"
            value={summary.inHubCount}
            helperText="รอรับเข้า / คัดแยก / พร้อมนำส่ง"
            icon={<Building2 className="w-5 h-5" aria-hidden="true" />}
            accentTone="blue"
          />
          <SummaryMetric
            label="กำลังนำส่งปลายทาง"
            value={summary.outForDeliveryCount}
            helperText="อยู่ระหว่างเดินทางไปยังหน่วยงาน"
            icon={<Truck className="w-5 h-5" aria-hidden="true" />}
            accentTone="amber"
          />
          <SummaryMetric
            label={isLiveMode ? 'ส่งมอบสำเร็จ' : 'ส่งมอบสำเร็จ (ตัวอย่าง)'}
            value={summary.deliveredCount}
            helperText={`พบปัญหา/ยกเลิก ${summary.issueCount} รายการ`}
            icon={<CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
            accentTone="green"
          />
        </div>
      </section>

      {/* Main 2-column Dashboard Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Delivery Activity */}
        <section className="lg:col-span-7 space-y-4" aria-label="กิจกรรมจัดส่งล่าสุด">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isLiveMode ? 'รายการจัดส่งล่าสุด' : 'รายการจัดส่งล่าสุด (ตัวอย่าง)'}
              </h2>
              <p className="text-xs text-slate-500">
                คลิกเลือกรายการเพื่อดู Timeline การส่งผ่าน Central Hub
              </p>
            </div>

            {!isLiveMode && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/60 border border-slate-200/80 text-xs"
                role="group"
                aria-label="ทดสอบสถานะหน้าจอ"
              >
                {(
                  [
                    { id: 'normal', label: 'ข้อมูลปกติ' },
                    { id: 'loading', label: 'กำลังโหลด' },
                    { id: 'empty', label: 'ว่าง' },
                    { id: 'error', label: 'ผิดพลาด' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewState(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      previewState === tab.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {effectiveState === 'loading' ? (
            <LoadingSkeleton rows={4} />
          ) : effectiveState === 'error' ? (
            <ErrorState
              description="ไม่สามารถดึงข้อมูลรายการจัดส่งได้ในขณะนี้"
              onRetry={() => setPreviewState('normal')}
            />
          ) : effectiveState === 'empty' || recentDeliveries.length === 0 ? (
            <EmptyState
              title={isLiveMode ? 'ยังไม่มีรายการจัดส่งในฐานข้อมูล' : 'ยังไม่มีรายการจัดส่งตัวอย่าง'}
              description={
                isLiveMode
                  ? 'กดปุ่ม "สร้างรายการจัดส่ง" เพื่อบันทึกรายการแรกลงใน Cloud Firestore'
                  : 'เมื่อผู้ส่งสร้างรายการจัดส่งใหม่ รายการจะปรากฏในส่วนนี้พร้อมสถานะล่าสุด'
              }
              actionLabel={isLiveMode ? 'สร้างรายการจัดส่งใหม่' : 'กลับสู่ข้อมูลตัวอย่าง'}
              onAction={isLiveMode ? onOpenCreateModal : () => setPreviewState('normal')}
            />
          ) : (
            <div className="glass-surface rounded-3xl overflow-hidden divide-y divide-slate-200/70">
              {recentDeliveries.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 hover:bg-white/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {item.trackingNo}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ITEM_TYPE_LABEL[item.itemType]}</span>
                      {item.urgent && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-orange-600">ด่วน</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.updatedAt}</span>
                    </div>

                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.description}
                    </p>

                    <p className="text-xs text-slate-600 truncate">
                      {item.originDepartment} → {item.destinationDepartment}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <StatusBadge status={item.status} compact />
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onSelectTracking(item.trackingNo)}
                    >
                      ติดตาม
                    </GlassButton>
                  </div>
                </div>
              ))}

              <div className="px-5 py-3.5 bg-white/40 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  แสดง {recentDeliveries.length} จากทั้งหมด {deliveries.length} รายการ
                </span>
                <button
                  type="button"
                  onClick={() => onGoToDeliveries('ALL')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                >
                  <span>ดูรายการทั้งหมด</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Status Overview & Quick Workflow */}
        <section className="lg:col-span-5 space-y-5" aria-label="ภาพรวมสถานะการจัดส่ง">
          <div className="glass-surface rounded-3xl p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">สถานะตามขั้นตอน Central Hub</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คลิกเพื่อกรองดูรายการในสถานะนั้น
              </p>
            </div>

            <div className="space-y-3">
              {stageCounts.map(({ state, count }) => {
                const meta = DELIVERY_STATUS_META[state];
                const labelText =
                  state === DeliveryState.DELIVERY_FAILED
                    ? 'นำส่งไม่สำเร็จ / ส่งคืน / ยกเลิก'
                    : meta.label;
                const percentage =
                  deliveries.length > 0 ? Math.round((count / deliveries.length) * 100) : 0;

                const barColor =
                  meta.tone === 'green'
                    ? 'bg-emerald-500'
                    : meta.tone === 'amber'
                      ? 'bg-amber-500'
                      : meta.tone === 'blue'
                        ? 'bg-blue-500'
                        : meta.tone === 'red'
                          ? 'bg-red-500'
                          : 'bg-slate-400';

                return (
                  <button
                    key={state}
                    type="button"
                    onClick={() => onGoToDeliveries(state)}
                    className="w-full text-left group cursor-pointer rounded-xl p-2 -mx-2 hover:bg-white/60 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700 group-hover:text-slate-900">
                        {labelText}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {count} รายการ ({percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/75 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(percentage, count > 0 ? 8 : 0)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-surface glass-prismatic-edge rounded-3xl p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              {isLiveMode ? 'จัดการรายการจัดส่งด่วน' : 'เริ่มต้นทดสอบขั้นตอนจัดส่ง'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isLiveMode
                ? 'สร้างคำขอจัดส่งใหม่เข้าระบบ Cloud Firestore หรือเปิดพื้นที่ทำงาน Central Hub เพื่อดำเนินการรับเข้าและคัดแยก'
                : 'ลองสร้างรายการตัวอย่างเพื่อดูการทำงานของหน้าจอ หรือเข้าสู่ระบบด้วย Google เพื่อบันทึกจริง'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <GlassButton
                variant="primary"
                size="md"
                onClick={onOpenCreateModal}
                icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                สร้างรายการจัดส่ง
              </GlassButton>
              <GlassButton variant="secondary" size="md" onClick={onGoToHub}>
                เปิด Central Hub
              </GlassButton>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
