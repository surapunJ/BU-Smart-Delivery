import React, { useEffect, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { DEMO_DEPARTMENTS } from '../../data/mockDeliveries';
import { CreateDeliveryFormInput, DeliveryItemType, DemoDepartment } from '../../types/delivery';
import { validateCreateDeliveryForm, ValidationErrors } from '../../utils/deliveryLogic';
import { SelectField, TextField } from '../ui/FormControls';
import { GlassButton } from '../ui/GlassButton';
import { ModalDialog } from '../ui/ModalDialog';
import { DemoNotice } from '../ui/StatusBadge';

interface CreateDeliveryModalProps {
  open: boolean;
  isLiveMode: boolean;
  defaultSenderName: string;
  departments: DemoDepartment[];
  submitting?: boolean;
  onClose: () => void;
  onSubmitDelivery: (input: CreateDeliveryFormInput) => Promise<void> | void;
}

export function CreateDeliveryModal({
  open,
  isLiveMode,
  defaultSenderName,
  departments,
  submitting = false,
  onClose,
  onSubmitDelivery,
}: CreateDeliveryModalProps) {
  const deptList = (departments.length > 0 ? departments : DEMO_DEPARTMENTS).filter(
    (d) => d.active
  );
  const firstDept = deptList[0]?.name ?? DEMO_DEPARTMENTS[0].name;
  const secondDept = deptList[1]?.name ?? DEMO_DEPARTMENTS[2].name;

  const [form, setForm] = useState<CreateDeliveryFormInput>({
    itemType: DeliveryItemType.DOCUMENT,
    description: '',
    senderName: defaultSenderName,
    originDepartment: firstDept,
    recipientName: '',
    recipientEmail: '',
    destinationDepartment: secondDept,
    urgent: false,
    note: '',
  });
  const [errors, setErrors] = useState<ValidationErrors>({});

  useEffect(() => {
    if (open) {
      setForm((prev) => ({
        ...prev,
        senderName: prev.senderName || defaultSenderName,
        originDepartment: prev.originDepartment || firstDept,
        destinationDepartment: prev.destinationDepartment || secondDept,
      }));
    }
  }, [open, defaultSenderName, firstDept, secondDept]);

  const activeDepartmentOptions = deptList.map((d) => ({
    value: d.name,
    label: `${d.name} (${d.building})`,
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateCreateDeliveryForm(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    await onSubmitDelivery(form);
    setForm({
      itemType: DeliveryItemType.DOCUMENT,
      description: '',
      senderName: defaultSenderName,
      originDepartment: firstDept,
      recipientName: '',
      recipientEmail: '',
      destinationDepartment: secondDept,
      urgent: false,
      note: '',
    });
    setErrors({});
    onClose();
  };

  const handleClose = () => {
    if (submitting) return;
    setErrors({});
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title={
        isLiveMode
          ? 'สร้างรายการจัดส่งใหม่ (Cloud Firestore)'
          : 'สร้างรายการจัดส่ง (โหมดตัวอย่าง Demo)'
      }
      subtitle={
        isLiveMode
          ? 'บันทึกคำขอจัดส่งจริงลงในฐานข้อมูล Cloud Firestore พร้อมเหตุการณ์เริ่มต้น'
          : 'จำลองการสร้างคำขอจัดส่งในหน่วยความจำหน้าจอ (เข้าสู่ระบบ Google เพื่อบันทึกจริง)'
      }
      maxWidthClass="max-w-xl"
    >
      <form id="create-delivery-form" onSubmit={handleSubmit} className="space-y-4">
        <DemoNotice
          compact
          title={
            isLiveMode
              ? 'เชื่อมต่อฐานข้อมูล Cloud Firestore แล้ว'
              : 'ฟอร์มตัวอย่าง (Demo Mode)'
          }
          description={
            isLiveMode
              ? 'เมื่อกดยืนยัน ระบบจะสร้างเอกสารใหม่ในคอลเลกชัน deliveries และประวัติเหตุการณ์เริ่มต้นในสถานะ PENDING_DROP_OFF'
              : 'ยังไม่ได้เข้าสู่ระบบ Google ข้อมูลที่สร้างจะแสดงเฉพาะบนหน้าจอชั่วคราวเท่านั้น'
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SelectField
            label="ประเภทสิ่งของ"
            value={form.itemType}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, itemType: e.target.value as DeliveryItemType }))
            }
            options={[
              { value: DeliveryItemType.DOCUMENT, label: 'เอกสาร' },
              { value: DeliveryItemType.PARCEL, label: 'พัสดุ' },
              { value: DeliveryItemType.EQUIPMENT, label: 'อุปกรณ์สำนักงาน' },
            ]}
          />

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none min-h-10">
              <input
                type="checkbox"
                checked={form.urgent}
                onChange={(e) => setForm((prev) => ({ ...prev, urgent: e.target.checked }))}
                className="w-4 h-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>ระบุเป็นรายการเร่งด่วน</span>
            </label>
          </div>
        </div>

        <TextField
          label="รายละเอียดสิ่งของ *"
          placeholder="เช่น แฟ้มเอกสารขออนุมัติโครงการ"
          value={form.description}
          maxLength={300}
          error={errors.description}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, description: e.target.value }));
            if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            label="ชื่อผู้ส่ง *"
            value={form.senderName}
            maxLength={100}
            error={errors.senderName}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, senderName: e.target.value }));
              if (errors.senderName) setErrors((prev) => ({ ...prev, senderName: undefined }));
            }}
          />
          <SelectField
            label="หน่วยงานต้นทาง *"
            value={form.originDepartment}
            error={errors.originDepartment}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, originDepartment: e.target.value }));
              if (errors.originDepartment)
                setErrors((prev) => ({ ...prev, originDepartment: undefined }));
            }}
            options={activeDepartmentOptions}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            label="ชื่อผู้รับปลายทาง *"
            placeholder="เช่น สุชาดา จำลอง"
            value={form.recipientName}
            maxLength={100}
            error={errors.recipientName}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, recipientName: e.target.value }));
              if (errors.recipientName) setErrors((prev) => ({ ...prev, recipientName: undefined }));
            }}
          />
          <SelectField
            label="หน่วยงานปลายทาง *"
            value={form.destinationDepartment}
            error={errors.destinationDepartment}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, destinationDepartment: e.target.value }));
              if (errors.destinationDepartment)
                setErrors((prev) => ({ ...prev, destinationDepartment: undefined }));
            }}
            options={activeDepartmentOptions}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            label="อีเมลมหาวิทยาลัยผู้รับ *"
            type="email"
            placeholder="เช่น staff@bu.ac.th"
            value={form.recipientEmail ?? ''}
            maxLength={150}
            error={errors.recipientEmail}
            onChange={(e) => { setForm((prev) => ({ ...prev, recipientEmail: e.target.value })); if (errors.recipientEmail) setErrors((prev) => ({ ...prev, recipientEmail: undefined })); }}
          />
          <TextField
            label="หมายเหตุเพิ่มเติม (ไม่บังคับ)"
            placeholder="เช่น ส่งที่เคาน์เตอร์ธุรการชั้น 3"
            value={form.note ?? ''}
            maxLength={300}
            onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/70">
          <GlassButton variant="secondary" onClick={handleClose} disabled={submitting}>
            ยกเลิก
          </GlassButton>
          <GlassButton
            type="submit"
            variant="primary"
            disabled={submitting}
            icon={<PackagePlus className="w-4 h-4" aria-hidden="true" />}
          >
            {submitting
              ? 'กำลังบันทึก...'
              : isLiveMode
                ? 'บันทึกรายการจัดส่ง'
                : 'สร้างรายการตัวอย่าง (Demo)'}
          </GlassButton>
        </div>
      </form>
    </ModalDialog>
  );
}
