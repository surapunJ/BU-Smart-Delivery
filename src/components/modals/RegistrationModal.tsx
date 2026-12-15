import React, { useState } from 'react';
import { ShieldCheck, UserCheck } from 'lucide-react';
import { DEMO_DEPARTMENTS } from '../../data/mockDeliveries';
import { DemoDepartment } from '../../types/delivery';
import { SelectField, TextField } from '../ui/FormControls';
import { GlassButton } from '../ui/GlassButton';
import { ModalDialog } from '../ui/ModalDialog';
import { DemoNotice } from '../ui/StatusBadge';

interface RegistrationModalProps {
  open: boolean;
  userEmail: string;
  defaultName: string;
  departments: DemoDepartment[];
  isBootstrapAdmin: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (name: string, department: string) => Promise<void>;
}

export function RegistrationModal({
  open,
  userEmail,
  defaultName,
  departments,
  isBootstrapAdmin,
  submitting,
  onClose,
  onSubmit,
}: RegistrationModalProps) {
  const deptList = departments.length > 0 ? departments : DEMO_DEPARTMENTS;
  const [name, setName] = useState(defaultName);
  const [department, setDepartment] = useState(deptList[0]?.name ?? '');
  const [pdpaAccepted, setPdpaAccepted] = useState(true);
  const [error, setError] = useState('');

  const isBuDomain = userEmail.toLowerCase().endsWith('@bu.ac.th');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('กรุณาระบุชื่อ-นามสกุลผู้ใช้งาน');
      return;
    }
    if (!department.trim()) {
      setError('กรุณาเลือกหน่วยงานต้นสังกัด');
      return;
    }
    if (!pdpaAccepted) {
      setError('กรุณายอมรับประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนลงทะเบียน');
      return;
    }
    setError('');
    await onSubmit(name.trim(), department.trim());
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="ลงทะเบียนผู้ใช้งาน BU Smart Delivery"
      subtitle="บันทึกโปรไฟล์เข้าสู่ฐานข้อมูล Firestore เพื่อเริ่มใช้งานระบบ"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <DemoNotice
          compact
          title={
            isBootstrapAdmin
              ? 'บัญชีผู้ดูแลระบบเริ่มต้น (System Admin)'
              : isBuDomain
                ? 'ยืนยันบัญชีมหาวิทยาลัย (@bu.ac.th)'
                : 'บัญชี Google ทั่วไป (โหมดทดสอบ)'
          }
          description={
            isBootstrapAdmin
              ? 'บัญชีนี้จะได้รับสิทธิ์ System Admin และสถานะ ACTIVE ทันทีเพื่อจัดการระบบและอนุมัติคำขอลงทะเบียน'
              : 'คำขอลงทะเบียนจะบันทึกสถานะ PENDING เพื่อให้ผู้ดูแลระบบตรวจสอบและอนุมัติสิทธิ์ใช้งาน (คุณยังสามารถสร้างและติดตามรายการของตนเองได้ทันที)'
          }
        />

        <div className="glass-surface-subtle rounded-2xl px-4 py-3 text-xs text-slate-600 flex items-center justify-between gap-2">
          <span>อีเมล Google ที่เข้าสู่ระบบ:</span>
          <span className="font-mono font-semibold text-slate-900">{userEmail}</span>
        </div>

        <TextField
          label="ชื่อ-นามสกุล *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ระบุชื่อ-นามสกุลของคุณ"
        />

        <SelectField
          label="หน่วยงานสังกัด *"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          options={deptList.map((d) => ({
            value: d.name,
            label: `${d.name} (${d.building})`,
          }))}
        />

        <div className="glass-surface-subtle rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>ประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA · Security Level 3)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            ระบบจัดเก็บชื่อ อีเมล และหน่วยงานของคุณเพื่อใช้ระบุตัวตนผู้ส่ง/ผู้รับและบันทึกหลักฐานการจัดส่งภายในเท่านั้น
            ข้อมูลส่วนบุคคลจะถูกจำกัดการเข้าถึงตามสิทธิ์ใน Firestore Security Rules
          </p>
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={pdpaAccepted}
              onChange={(e) => setPdpaAccepted(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>รับทราบและยินยอมให้บันทึกข้อมูลโปรไฟล์เพื่อใช้งานระบบ</span>
          </label>
        </div>

        {error && (
          <p className="text-xs text-red-600" role="alert">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-200/70">
          <GlassButton variant="secondary" onClick={onClose} disabled={submitting}>
            ข้ามไว้ก่อน
          </GlassButton>
          <GlassButton
            type="submit"
            variant="blue"
            disabled={submitting}
            icon={<UserCheck className="w-4 h-4" aria-hidden="true" />}
          >
            {submitting ? 'กำลังบันทึก...' : 'ยืนยันลงทะเบียนใน Firestore'}
          </GlassButton>
        </div>
      </form>
    </ModalDialog>
  );
}
