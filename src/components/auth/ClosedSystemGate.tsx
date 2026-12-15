import React from 'react';
import { AlertTriangle, Building2, Lock, LogIn, Package, ShieldCheck } from 'lucide-react';
import { GlassButton } from '../ui/GlassButton';

interface ClosedSystemGateProps {
  signingIn: boolean;
  rejectMessage: string | null;
  onSignIn: () => void;
}

export function ClosedSystemGate({
  signingIn,
  rejectMessage,
  onSignIn,
}: ClosedSystemGateProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg glass-surface glass-prismatic-edge rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl btn-glass-orange flex items-center justify-center shrink-0">
            <Package className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-orange-600">
              Closed System · Bangkok University
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              BU Smart Delivery
            </h1>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            ระบบบริหารจัดการการรับ-ส่งเอกสารและสิ่งของภายใน (ระบบปิด)
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            กรุณาเข้าสู่ระบบด้วยบัญชี Google ของมหาวิทยาลัยกรุงเทพ (
            <span className="font-mono font-semibold text-slate-800">@bu.ac.th</span>)
            เพื่อยืนยันตัวตนและตรวจสอบสิทธิ์การใช้งานจากเซิร์ฟเวอร์
          </p>
        </div>

        {rejectMessage && (
          <div
            className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 flex items-start gap-3 text-xs text-red-800"
            role="alert"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{rejectMessage}</span>
          </div>
        )}

        <div className="glass-surface-subtle rounded-2xl p-4 space-y-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>จำกัดการเข้าถึงเฉพาะอีเมล @bu.ac.th ที่ผ่านการยืนยันตัวตนแล้วเท่านั้น</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>ตรวจสอบ Firebase ID Token และสิทธิ์บทบาท (RBAC) บน Backend ทุกคำขอ</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>บันทึกประวัติเหตุการณ์และ Audit Log ตามมาตรฐานความปลอดภัยข้อมูล</span>
          </div>
        </div>

        <div className="pt-1">
          <GlassButton
            variant="blue"
            size="lg"
            disabled={signingIn}
            onClick={onSignIn}
            icon={<LogIn className="w-4 h-4" aria-hidden="true" />}
            className="w-full"
          >
            {signingIn ? 'กำลังตรวจสอบบัญชี @bu.ac.th...' : 'เข้าสู่ระบบด้วย Google (@bu.ac.th)'}
          </GlassButton>
        </div>
      </div>
    </div>
  );
}
