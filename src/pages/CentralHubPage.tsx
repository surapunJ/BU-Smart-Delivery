import React, { useState } from 'react';
import { Eye, LogIn, QrCode, RefreshCw } from 'lucide-react';
import { DeliveryRecord, HubQueueTab } from '../types/delivery';
import { groupDeliveriesForHub, ITEM_TYPE_LABEL } from '../utils/deliveryLogic';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice, StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/ViewStates';

interface CentralHubPageProps {
  deliveries: DeliveryRecord[];
  isLiveMode: boolean;
  isStaffOrAdmin: boolean;
  onSignIn: () => void;
  onSelectTracking: (trackingNo: string) => void;
  onOpenStatusModal: (delivery: DeliveryRecord) => void;
  onShowUnavailableToast: (featureName: string) => void;
}

const HUB_TABS: { id: HubQueueTab; label: string; description: string }[] = [
  {
    id: 'incoming',
    label: 'รอรับเข้า / รับเข้าแล้ว',
    description: 'รายการที่ผู้ส่งสร้างคำขอแล้ว รอนำส่งที่จุดส่วนกลางหรือรับเข้า Hub แล้ว',
  },
  {
    id: 'sorting',
    label: 'กำลังคัดแยก',
    description: 'รายการที่อยู่ระหว่างคัดแยกตามโซนอาคารและหน่วยงานปลายทาง',
  },
  {
    id: 'ready',
    label: 'พร้อมนำส่ง',
    description: 'รายการที่คัดแยกเรียบร้อยแล้ว รอมอบหมายเจ้าหน้าที่นำส่ง',
  },
  {
    id: 'dispatched',
    label: 'นำส่งออกแล้ว / เสร็จสิ้น',
    description: 'รายการที่ออกจาก Central Hub เพื่อนำส่งไปยังหน่วยงานปลายทาง',
  },
];

export function CentralHubPage({
  deliveries,
  isLiveMode,
  isStaffOrAdmin,
  onSignIn,
  onSelectTracking,
  onOpenStatusModal,
  onShowUnavailableToast,
}: CentralHubPageProps) {
  const [activeTab, setActiveTab] = useState<HubQueueTab>('incoming');
  const queues = groupDeliveriesForHub(deliveries);
  const currentList = queues[activeTab];
  const currentTabInfo = HUB_TABS.find((t) => t.id === activeTab)!;

  return (
    <div className="space-y-5">
      {isLiveMode ? (
        isStaffOrAdmin ? (
          <DemoNotice
            compact
            tone="emerald"
            title="Central Hub (Live) — โหมดปฏิบัติงานเจ้าหน้าที่"
            description="คุณมีสิทธิ์ Hub Staff / Delivery Staff / System Admin สามารถอัปเดตคิวงานรับเข้า คัดแยก และนำส่งลง Firestore ได้ทันที"
          />
        ) : (
          <DemoNotice
            compact
            tone="amber"
            title="จำกัดสิทธิ์เฉพาะเจ้าหน้าที่ Hub / ผู้นำส่ง / ผู้ดูแลระบบ"
            description="บัญชีปัจจุบันมีสิทธิ์ระดับผู้ส่ง (Sender) จึงดูได้เฉพาะคิวงานของตนเอง หากต้องการปฏิบัติงาน Hub กรุณาติดต่อ System Admin เพื่ออนุมัติบทบาทเป็น ACTIVE"
          />
        )
      ) : (
        <DemoNotice
          compact
          title="ข้อมูลตัวอย่าง (DEMO) — พื้นที่ปฏิบัติงาน Central Hub"
          description="ปุ่มจำลองสถานะจะอัปเดตเฉพาะข้อมูลตัวอย่างในหน้าจอ เข้าสู่ระบบด้วย Google เพื่อปฏิบัติงานบนฐานข้อมูลจริง"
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

      {/* Hub Toolbar & Queue Tabs */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/80 overflow-x-auto"
          role="tablist"
          aria-label="คิวงาน Central Hub"
        >
          {HUB_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = queues[tab.id].length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                    isActive ? 'bg-orange-50 text-orange-700' : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <GlassButton
          variant="secondary"
          size="md"
          onClick={() => onShowUnavailableToast('สแกน QR Code รับเข้า Central Hub')}
          icon={<QrCode className="w-4 h-4 text-slate-400" aria-hidden="true" />}
        >
          สแกน QR (เร็วๆ นี้)
        </GlassButton>
      </div>

      {/* Queue Description */}
      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">{currentTabInfo.description}</p>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          ทั้งหมด {currentList.length} รายการ
        </span>
      </div>

      {/* Queue Items */}
      {currentList.length === 0 ? (
        <EmptyState
          title="ไม่มีรายการในคิวนี้"
          description="ลองสลับแท็บคิวงานอื่น หรือรอรายการจัดส่งเข้าสู่ขั้นตอนนี้"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentList.map((item) => (
            <article
              key={item.id}
              className="glass-surface rounded-3xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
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
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-1">
                      {item.description}
                    </h3>
                  </div>
                  <StatusBadge status={item.status} compact />
                </div>

                <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-200/60">
                  <p>
                    <span className="text-slate-400">ต้นทาง:</span> {item.originDepartment} (
                    {item.senderName})
                  </p>
                  <p>
                    <span className="text-slate-400">ปลายทาง:</span> {item.destinationDepartment} (
                    {item.recipientName})
                  </p>
                  {item.assignedCourier && (
                    <p>
                      <span className="text-slate-400">ผู้นำส่ง:</span> {item.assignedCourier}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                <GlassButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onSelectTracking(item.trackingNo)}
                  icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  ดูรายละเอียด
                </GlassButton>
                {(!isLiveMode || isStaffOrAdmin) && (
                  <GlassButton
                    variant="blue"
                    size="sm"
                    onClick={() => onOpenStatusModal(item)}
                    icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    {isLiveMode ? 'อัปเดตสถานะ Hub' : 'จำลองเปลี่ยนสถานะ'}
                  </GlassButton>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
