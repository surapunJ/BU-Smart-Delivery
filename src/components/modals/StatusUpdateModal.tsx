import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DeliveryRecord, DeliveryState, UserRoleName } from '../../types/delivery';
import { DELIVERY_STATUS_META, getAllowedNextStatesForRole, getSuggestedNextStates } from '../../utils/deliveryLogic';
import { SelectField, TextField } from '../ui/FormControls';
import { GlassButton } from '../ui/GlassButton';
import { ModalDialog } from '../ui/ModalDialog';
import { DemoNotice, StatusBadge } from '../ui/StatusBadge';

interface StatusUpdateModalProps {
  delivery: DeliveryRecord | null;
  isLiveMode: boolean;
  isStaffOrAdmin?: boolean;
  userRole?: UserRoleName | null;
  currentUid?: string;
  submitting?: boolean;
  onClose: () => void;
  onConfirmStatus: (
    delivery: DeliveryRecord,
    nextState: DeliveryState,
    remark: string
  ) => Promise<void> | void;
}

export function StatusUpdateModal({
  delivery,
  isLiveMode,
  isStaffOrAdmin = true,
  userRole = null,
  currentUid,
  submitting = false,
  onClose,
  onConfirmStatus,
}: StatusUpdateModalProps) {
  const [nextState, setNextState] = useState<DeliveryState>(DeliveryState.RECEIVED_AT_HUB);
  const [remark, setRemark] = useState('');

  const suggested = delivery ? getSuggestedNextStates(delivery.status) : [];
  const owner = Boolean(delivery && currentUid && delivery.senderUid === currentUid);
  const liveRoleOptions = delivery ? getAllowedNextStatesForRole(delivery.status, userRole, owner).filter(state => !(userRole === 'Delivery Staff' && delivery.assignedCourierUid !== currentUid)) : [];
  const allOptions = isLiveMode ? liveRoleOptions : suggested;

  useEffect(() => {
    if (delivery) {
      const options = isLiveMode
        ? getAllowedNextStatesForRole(delivery.status, userRole, Boolean(currentUid && delivery.senderUid === currentUid)).filter(state => !(userRole === 'Delivery Staff' && delivery.assignedCourierUid !== currentUid))
        : getSuggestedNextStates(delivery.status);
      setNextState(options[0] ?? DeliveryState.RECEIVED_AT_HUB);
      setRemark('');
    }
  }, [delivery, isLiveMode, isStaffOrAdmin, userRole, currentUid]);

  if (!delivery) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (allOptions.length === 0) return;
    await onConfirmStatus(delivery, nextState, remark.trim());
    onClose();
  };

  return (
    <ModalDialog
      open={Boolean(delivery)}
      onClose={submitting ? () => {} : onClose}
      title={isLiveMode ? 'อัปเดตสถานะใน Firestore' : 'จำลองเปลี่ยนสถานะรายการ (Demo)'}
      subtitle={`เลขติดตาม: ${delivery.trackingNo}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <DemoNotice
          compact
          tone={isLiveMode ? 'emerald' : 'blue'}
          title={
            isLiveMode
              ? 'บันทึกสถานะและเหตุการณ์ลง Firestore'
              : 'จำลองการเปลี่ยนสถานะบนหน้าจอเท่านั้น'
          }
          description={
            isLiveMode
              ? isStaffOrAdmin
                ? 'ระบบจะตรวจสอบบทบาทและลำดับสถานะที่ Backend ก่อนบันทึกประวัติเหตุการณ์' 
                : 'ผู้ส่งสามารถยกเลิกรายการได้เฉพาะเมื่อสถานะยังเป็น "รอส่งเข้า Central Hub" เท่านั้น'
              : 'โหมด Demo จะปรับข้อมูลเฉพาะในหน่วยความจำหน้าจอเท่านั้น'
          }
        />

        <div className="glass-surface-subtle rounded-2xl p-4 space-y-2">
          <p className="text-xs text-slate-500">รายการที่เลือก</p>
          <p className="text-sm font-semibold text-slate-900">{delivery.description}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-500">สถานะปัจจุบัน:</span>
            <StatusBadge status={delivery.status} compact />
          </div>
        </div>

        {allOptions.length === 0 ? (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
            รายการนี้อยู่ในขั้นตอนดำเนินการของ Central Hub หรือเสร็จสิ้นแล้ว จึงไม่สามารถเปลี่ยนแปลงสถานะด้วยสิทธิ์ผู้ส่งทั่วไปได้
          </p>
        ) : (
          <>
            <SelectField
              label="เลือกสถานะถัดไป"
              value={nextState}
              onChange={(e) => setNextState(e.target.value as DeliveryState)}
              options={allOptions.map((st) => ({
                value: st,
                label: DELIVERY_STATUS_META[st].label,
              }))}
            />

            <TextField
              label="หมายเหตุประกอบเหตุการณ์"
              placeholder="เช่น เจ้าหน้าที่ Hub ตรวจสอบและคัดแยกแล้ว"
              value={remark}
              maxLength={300}
              onChange={(e) => setRemark(e.target.value)}
            />
          </>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-200/70">
          <GlassButton variant="secondary" onClick={onClose} disabled={submitting}>
            ปิด
          </GlassButton>
          {allOptions.length > 0 && (
            <GlassButton
              type="submit"
              variant="blue"
              disabled={submitting}
              icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              {submitting
                ? 'กำลังบันทึก...'
                : isLiveMode
                  ? 'บันทึกการเปลี่ยนสถานะ'
                  : 'จำลองเปลี่ยนสถานะ'}
            </GlassButton>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
