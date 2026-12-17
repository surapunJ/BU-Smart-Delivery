import React, { useEffect, useState } from 'react';
import { Eye, LogIn, Search, RefreshCw } from 'lucide-react';
import { DeliveryRecord, HubQueueTab, UserRoleName } from '../types/delivery';
import { callPrivateApi } from '../services/appScriptApi';
import { groupDeliveriesForHub, ITEM_TYPE_LABEL } from '../utils/deliveryLogic';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice, StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/ViewStates';

interface CentralHubPageProps {
  deliveries: DeliveryRecord[];
  isLiveMode: boolean;
  isStaffOrAdmin: boolean;
  userRole?: UserRoleName | null;
  currentUid?: string;
  onSignIn: () => void;
  onSelectTracking: (trackingNo: string) => void;
  onOpenStatusModal: (delivery: DeliveryRecord) => void;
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
  userRole = null,
  currentUid,
  onSignIn,
  onSelectTracking,
  onOpenStatusModal,
}: CentralHubPageProps) {
  const [activeTab, setActiveTab] = useState<HubQueueTab>('incoming');
  const [couriers, setCouriers] = useState<Array<{ uid: string; name: string; department: string }>>([]);
  const [selectedCouriers, setSelectedCouriers] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignmentMessage, setAssignmentMessage] = useState('');
  const [trackingSearch, setTrackingSearch] = useState('');
  const canAssign = userRole === 'Hub Staff' || userRole === 'System Admin';

  useEffect(() => {
    if (!isLiveMode || !canAssign) return;
    callPrivateApi<Array<{ uid: string; name: string; department: string }>>('hub.couriers.list')
      .then(setCouriers)
      .catch(error => setAssignmentMessage(error instanceof Error ? error.message : 'โหลดรายชื่อผู้นำส่งไม่สำเร็จ'));
  }, [isLiveMode, canAssign]);

  const assignCourier = async (delivery: DeliveryRecord) => {
    const courierUid = selectedCouriers[delivery.id];
    if (!courierUid) { setAssignmentMessage('กรุณาเลือกเจ้าหน้าที่นำส่ง'); return; }
    setAssigningId(delivery.id); setAssignmentMessage('');
    try {
      const result = await callPrivateApi<{ courierName: string }>('deliveries.assign', { deliveryId: delivery.id, courierUid });
      setAssignmentMessage(`มอบหมาย ${result.courierName} ให้ ${delivery.trackingNo} แล้ว`);
    } catch (error) { setAssignmentMessage(error instanceof Error ? error.message : 'มอบหมายงานไม่สำเร็จ'); }
    finally { setAssigningId(null); }
  };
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

        <form onSubmit={event => { event.preventDefault(); if (trackingSearch.trim()) onSelectTracking(trackingSearch.trim()); }} className="flex items-center gap-2 min-w-0">
          <input value={trackingSearch} onChange={event => setTrackingSearch(event.target.value)} placeholder="ค้นหา Tracking No." aria-label="ค้นหาเลขติดตามใน Central Hub" className="w-44 sm:w-56 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs" />
          <GlassButton type="submit" variant="secondary" size="md" disabled={!trackingSearch.trim()} icon={<Search className="w-4 h-4 text-slate-400" aria-hidden="true" />}>ค้นหา</GlassButton>
        </form>
      </div>

      {/* Queue Description */}
      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">{currentTabInfo.description}</p>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          ทั้งหมด {currentList.length} รายการ
        </span>
      </div>

      {assignmentMessage && <p role="status" className="text-xs text-slate-600 px-1">{assignmentMessage}</p>}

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
                {(!isLiveMode || (isStaffOrAdmin && (userRole !== 'Delivery Staff' || (item.assignedCourierUid === currentUid && [ 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY' ].includes(item.status))))) && (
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
              {isLiveMode && canAssign && item.status === 'READY_FOR_DELIVERY' && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">มอบหมายเจ้าหน้าที่นำส่ง</p>
                  <div className="flex flex-wrap gap-2">
                    <select aria-label={`เลือกเจ้าหน้าที่นำส่ง ${item.trackingNo}`} value={selectedCouriers[item.id] || ''} onChange={e => setSelectedCouriers(prev => ({ ...prev, [item.id]: e.target.value }))} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                      <option value="">เลือก Delivery Staff</option>
                      {couriers.map(courier => <option key={courier.uid} value={courier.uid}>{courier.name} · {courier.department}</option>)}
                    </select>
                    <GlassButton variant="blue" size="sm" disabled={assigningId === item.id || couriers.length === 0} onClick={() => void assignCourier(item)}>{assigningId === item.id ? 'กำลังมอบหมาย…' : 'มอบหมาย'}</GlassButton>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
