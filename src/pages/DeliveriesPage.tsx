import React, { useState } from 'react';
import { Download, Eye, RotateCcw } from 'lucide-react';
import { DeliveryItemType, DeliveryRecord, DeliveryState } from '../types/delivery';
import {
  DELIVERY_STATUS_META,
  filterDeliveries,
  ITEM_TYPE_LABEL,
} from '../utils/deliveryLogic';
import { SearchBar, SelectField } from '../components/ui/FormControls';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice, StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/ViewStates';

interface DeliveriesPageProps {
  deliveries: DeliveryRecord[];
  initialStatusFilter: DeliveryState | 'ALL';
  isLiveMode: boolean;
  isStaffOrAdmin: boolean;
  currentUid?: string;
  loadingDeliveries?: boolean;
  onOpenCreateModal: () => void;
  onSelectTracking: (trackingNo: string) => void;
  onOpenStatusModal: (delivery: DeliveryRecord) => void;
  onShowUnavailableToast: (featureName: string) => void;
}

type UiPreviewMode = 'normal' | 'loading' | 'error';

export function DeliveriesPage({
  deliveries,
  initialStatusFilter,
  isLiveMode,
  isStaffOrAdmin,
  currentUid,
  loadingDeliveries = false,
  onOpenCreateModal,
  onSelectTracking,
  onOpenStatusModal,
  onShowUnavailableToast,
}: DeliveriesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryState | 'ALL'>(initialStatusFilter);
  const [typeFilter, setTypeFilter] = useState<DeliveryItemType | 'ALL'>('ALL');
  const [uiMode, setUiMode] = useState<UiPreviewMode>('normal');

  const filtered = filterDeliveries(deliveries, {
    searchQuery,
    statusFilter,
    typeFilter,
  });

  const hasActiveFilters =
    searchQuery.trim() !== '' || statusFilter !== 'ALL' || typeFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
  };

  const canUpdateItem = (item: DeliveryRecord) => {
    if (!isLiveMode) return true;
    if (isStaffOrAdmin) return true;
    return item.senderUid === currentUid && item.status === DeliveryState.PENDING_DROP_OFF;
  };

  const effectiveMode: UiPreviewMode =
    isLiveMode && loadingDeliveries && deliveries.length === 0 ? 'loading' : uiMode;

  return (
    <div className="space-y-5">
      <DemoNotice
        compact
        tone={isLiveMode ? 'emerald' : 'blue'}
        title={
          isLiveMode
            ? 'Cloud Firestore (Live) — รายการจัดส่ง'
            : 'ข้อมูลตัวอย่าง (DEMO) — รายการจัดส่งทั้งหมด'
        }
        description={
          isLiveMode
            ? isStaffOrAdmin
              ? 'กำลังแสดงรายการจัดส่งทั้งหมดจาก Firestore (สูงสุด 50 รายการล่าสุด) คุณสามารถอัปเดตสถานะได้ตามสิทธิ์เจ้าหน้าที่'
              : 'กำลังแสดงรายการจัดส่งของคุณจาก Cloud Firestore (ผู้ส่งสามารถยกเลิกรายการได้ก่อนส่งเข้า Hub)'
            : 'การค้นหาและตัวกรองทำงานบนข้อมูลตัวอย่างในหน่วยความจำเท่านั้น เข้าสู่ระบบ Google เพื่อใช้งานข้อมูลจริง'
        }
      />

      {/* Search & Filter Controls */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex-1 min-w-0">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="ค้นหาเลข Tracking, รายละเอียด, ชื่อผู้ส่ง/ผู้รับ, หรือหน่วยงาน..."
              onQuickAdd={onOpenCreateModal}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <GlassButton
              variant="secondary"
              size="md"
              onClick={() => onShowUnavailableToast('ส่งออกรายงาน (Export)')}
              title="เตรียมเปิดใช้งานในเฟสถัดไป"
              icon={<Download className="w-4 h-4 text-slate-400" aria-hidden="true" />}
            >
              ส่งออกรายงาน
            </GlassButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
          <SelectField
            label="กรองตามสถานะ"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DeliveryState | 'ALL')}
            options={[
              { value: 'ALL', label: 'ทุกสถานะ' },
              ...(Object.keys(DELIVERY_STATUS_META) as DeliveryState[]).map((state) => ({
                value: state,
                label: DELIVERY_STATUS_META[state].label,
              })),
            ]}
          />

          <SelectField
            label="ประเภทสิ่งของ"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DeliveryItemType | 'ALL')}
            options={[
              { value: 'ALL', label: 'ทุกประเภท' },
              { value: DeliveryItemType.DOCUMENT, label: 'เอกสาร' },
              { value: DeliveryItemType.PARCEL, label: 'พัสดุ' },
              { value: DeliveryItemType.EQUIPMENT, label: 'อุปกรณ์สำนักงาน' },
            ]}
          />

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pb-0.5">
            {hasActiveFilters && (
              <GlassButton
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                ล้างตัวกรอง
              </GlassButton>
            )}

            {!isLiveMode && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs"
                role="group"
                aria-label="จำลองสถานะตาราง"
              >
                {(
                  [
                    { id: 'normal', label: 'ปกติ' },
                    { id: 'loading', label: 'โหลด' },
                    { id: 'error', label: 'ผิดพลาด' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setUiMode(m.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                      uiMode === m.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
        <span>
          พบ <strong className="font-mono tabular-nums text-slate-900">{filtered.length}</strong>{' '}
          รายการ
        </span>
        <span>{isLiveMode ? 'Cloud Firestore (Live)' : 'ข้อมูลตัวอย่าง (DEMO)'}</span>
      </div>

      {/* Table / List Content */}
      {effectiveMode === 'loading' ? (
        <LoadingSkeleton rows={5} />
      ) : effectiveMode === 'error' ? (
        <ErrorState
          description="ไม่สามารถโหลดรายการจัดส่งได้ในขณะนี้"
          onRetry={() => setUiMode('normal')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            hasActiveFilters
              ? 'ไม่พบรายการที่ตรงกับเงื่อนไข'
              : isLiveMode
                ? 'ยังไม่มีรายการจัดส่งของคุณใน Firestore'
                : 'ไม่มีรายการจัดส่ง'
          }
          description={
            hasActiveFilters
              ? 'ลองปรับคำค้นหาหรือรีเซ็ตตัวกรองเพื่อดูรายการทั้งหมด'
              : 'กดปุ่ม "สร้างรายการจัดส่ง" เพื่อเพิ่มคำขอจัดส่งใหม่'
          }
          actionLabel={hasActiveFilters ? 'ล้างตัวกรองทั้งหมด' : 'สร้างรายการจัดส่ง'}
          onAction={hasActiveFilters ? handleResetFilters : onOpenCreateModal}
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block glass-surface rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-white/40 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-3.5 whitespace-nowrap">เลขติดตาม</th>
                    <th className="py-3.5 px-3.5">รายละเอียดสิ่งของ</th>
                    <th className="py-3.5 px-3.5">เส้นทาง (ต้นทาง → ปลายทาง)</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">สถานะ</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">วันที่สร้าง</th>
                    <th className="py-3.5 px-3.5 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-sm">
                  {filtered.map((item) => {
                    const allowStatusUpdate = canUpdateItem(item);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-white/65 transition-colors align-middle"
                      >
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectTracking(item.trackingNo)}
                            className="font-mono text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline tabular-nums cursor-pointer"
                          >
                            {item.trackingNo}
                          </button>
                        </td>
                        <td className="py-3.5 px-3.5 max-w-[220px]">
                          <p className="font-medium text-slate-900 truncate" title={item.description}>
                            {item.description}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {ITEM_TYPE_LABEL[item.itemType]}
                            {item.urgent ? ' · ด่วน' : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-3.5 text-xs text-slate-700 max-w-[230px]">
                          <p
                            className="truncate font-medium"
                            title={`${item.originDepartment} → ${item.destinationDepartment}`}
                          >
                            {item.originDepartment} → {item.destinationDepartment}
                          </p>
                          <p className="text-slate-500 truncate mt-0.5">
                            ผู้ส่ง: {item.senderName} · ผู้รับ: {item.recipientName}
                          </p>
                        </td>
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <StatusBadge status={item.status} compact />
                        </td>
                        <td className="py-3.5 px-3.5 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {item.createdAt}
                        </td>
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <GlassButton
                              variant="secondary"
                              size="sm"
                              onClick={() => onSelectTracking(item.trackingNo)}
                              icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              รายละเอียด
                            </GlassButton>
                            {allowStatusUpdate && (
                              <GlassButton
                                variant="ghost"
                                size="sm"
                                onClick={() => onOpenStatusModal(item)}
                              >
                                {isLiveMode && !isStaffOrAdmin ? 'ยกเลิกรายการ' : 'เปลี่ยนสถานะ'}
                              </GlassButton>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List View */}
          <div className="md:hidden space-y-3">
            {filtered.map((item) => {
              const allowStatusUpdate = canUpdateItem(item);
              return (
                <div key={item.id} className="glass-surface rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                        {item.trackingNo}
                      </span>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{item.createdAt}</p>
                    </div>
                    <StatusBadge status={item.status} compact />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.description}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {item.originDepartment} → {item.destinationDepartment}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onSelectTracking(item.trackingNo)}
                      icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      ดูรายละเอียด
                    </GlassButton>
                    {allowStatusUpdate && (
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        onClick={() => onOpenStatusModal(item)}
                      >
                        {isLiveMode
                          ? isStaffOrAdmin
                            ? 'เปลี่ยนสถานะ'
                            : 'ยกเลิกรายการ'
                          : 'จำลองสถานะ'}
                      </GlassButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
