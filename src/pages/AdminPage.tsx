import React, { useState } from 'react';
import {
  Building2,
  Database,
  FileText,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
} from 'lucide-react';
import { DEMO_DEPARTMENTS, DEMO_ROLES, DEMO_USERS } from '../data/mockDeliveries';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';
import { ServerAuditLogEntry } from '../services/privateApiClient';
import { DemoDepartment, FirestoreUserProfile, UserRoleName } from '../types/delivery';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice } from '../components/ui/StatusBadge';
import { EmptyState, LoadingSkeleton } from '../components/ui/ViewStates';

type AdminTab = 'users' | 'departments' | 'roles' | 'audit' | 'settings';

const ROLE_OPTIONS: UserRoleName[] = [
  'Sender',
  'Hub Staff',
  'Delivery Staff',
  'Recipient',
  'System Admin',
];

interface AdminPageProps {
  isLiveMode: boolean;
  isAdmin: boolean;
  departments: DemoDepartment[];
  liveUsers: FirestoreUserProfile[];
  auditLogs: ServerAuditLogEntry[];
  loadingAdminData?: boolean;
  seedingAction?: boolean;
  onSignIn: () => void;
  onRefreshAuditLogs?: () => void;
  onUpdateUser: (
    uid: string,
    role: UserRoleName,
    accountStatus: 'ACTIVE' | 'PENDING'
  ) => Promise<void>;
  onSeedDepartments: () => Promise<void>;
  onSeedSampleDeliveries: () => Promise<void>;
  onShowDemoPreviewToast: (title: string, message: string) => void;
  onShowUnavailableToast: (featureName: string) => void;
}

export function AdminPage({
  isLiveMode,
  isAdmin,
  departments,
  liveUsers,
  auditLogs,
  loadingAdminData = false,
  seedingAction = false,
  onSignIn,
  onRefreshAuditLogs,
  onUpdateUser,
  onSeedDepartments,
  onSeedSampleDeliveries,
  onShowDemoPreviewToast,
  onShowUnavailableToast,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [pdpaNoticePreview, setPdpaNoticePreview] = useState(true);
  const [buddhistEraPreview, setBuddhistEraPreview] = useState(true);

  const canManageLive = isLiveMode && isAdmin;
  const shownDepartments = canManageLive ? departments : DEMO_DEPARTMENTS;

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'users',
      label: canManageLive ? 'ผู้ใช้งาน (Live)' : 'ผู้ใช้งาน (Demo)',
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'departments',
      label: canManageLive ? 'หน่วยงาน (Live)' : 'หน่วยงาน (Demo)',
      icon: <Building2 className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'roles',
      label: 'บทบาทและสิทธิ์',
      icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
    },
    ...(canManageLive
      ? [
          {
            id: 'audit' as AdminTab,
            label: 'Audit Log',
            icon: <FileText className="w-4 h-4" aria-hidden="true" />,
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'ตั้งค่าและการเชื่อมต่อ',
      icon: <Sliders className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  const handleRoleChange = async (user: FirestoreUserProfile, nextRole: UserRoleName) => {
    setUpdatingUid(user.uid);
    try {
      await onUpdateUser(user.uid, nextRole, user.accountStatus);
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleStatusToggle = async (user: FirestoreUserProfile) => {
    const nextStatus = user.accountStatus === 'ACTIVE' ? 'PENDING' : 'ACTIVE';
    setUpdatingUid(user.uid);
    try {
      await onUpdateUser(user.uid, user.role, nextStatus);
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {canManageLive ? (
        <DemoNotice
          tone="emerald"
          title="ผู้ดูแลระบบ (System Admin · Closed System Private API)"
          description="ทุกคำสั่งอนุมัติสิทธิ์ นำเข้าหน่วยงาน และตรวจสอบ Audit Log ทำงานผ่าน Private API ที่ตรวจสอบ ID Token และสิทธิ์จากฐานข้อมูลบนเซิร์ฟเวอร์"
        />
      ) : isLiveMode ? (
        <DemoNotice
          tone="amber"
          title="จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (System Admin)"
          description="บัญชีปัจจุบันไม่มีสิทธิ์ System Admin ในการแก้ไขผู้ใช้งานหรือหน่วยงานบน Firestore"
        />
      ) : (
        <DemoNotice
          title="ตัวอย่างหน้าจอผู้ดูแลระบบ"
          description="เข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบ (@bu.ac.th) เพื่อจัดการข้อมูลจริง"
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

      {/* Admin Sub-navigation */}
      <div className="glass-surface rounded-3xl p-2 inline-flex flex-wrap items-center gap-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'users' && (
        <section className="glass-surface rounded-3xl overflow-hidden" aria-label="ผู้ใช้งานระบบ">
          <div className="px-5 py-4 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {canManageLive
                  ? 'ผู้ใช้งานในระบบ (Cloud Firestore · Server RBAC)'
                  : 'รายชื่อผู้ใช้งานตัวอย่าง'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {canManageLive
                  ? 'กำหนดบทบาทและอนุมัติบัญชีผู้ใช้งานเป็น ACTIVE เพื่อเปิดสิทธิ์ตามหน้าที่'
                  : 'ข้อมูลสมมติสำหรับออกแบบตารางอนุมัติคำขอลงทะเบียน'}
              </p>
            </div>
            <GlassButton
              variant="secondary"
              size="sm"
              onClick={() => onShowUnavailableToast('ซิงค์รายชื่อบุคลากรจาก Google Sheets (DATA)')}
              icon={<Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
            >
              ซิงค์ Google Sheets (เร็วๆ นี้)
            </GlassButton>
          </div>

          {canManageLive ? (
            loadingAdminData ? (
              <div className="p-5">
                <LoadingSkeleton rows={4} />
              </div>
            ) : liveUsers.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="ยังไม่มีข้อมูลผู้ใช้งานที่ลงทะเบียนใน Firestore"
                  description="เมื่อผู้ใช้เข้าสู่ระบบด้วย Google (@bu.ac.th) และลงทะเบียนโปรไฟล์ ข้อมูลจะปรากฏในตารางนี้"
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-white/40 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                      <th className="py-3 px-4 whitespace-nowrap">อีเมล</th>
                      <th className="py-3 px-4 whitespace-nowrap">หน่วยงาน</th>
                      <th className="py-3 px-4 whitespace-nowrap">บทบาท</th>
                      <th className="py-3 px-4 whitespace-nowrap">สถานะบัญชี</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">การดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {liveUsers.map((user) => {
                      const isBusy = updatingUid === user.uid;
                      return (
                        <tr key={user.uid} className="hover:bg-white/60 transition-colors">
                          <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                            {user.name}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {user.email}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">{user.department}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            <select
                              aria-label={`เปลี่ยนบทบาทของ ${user.name}`}
                              value={user.role}
                              disabled={isBusy}
                              onChange={(e) =>
                                handleRoleChange(user, e.target.value as UserRoleName)
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              {ROLE_OPTIONS.map((roleOpt) => (
                                <option key={roleOpt} value={roleOpt}>
                                  {roleOpt}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${
                                user.accountStatus === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {user.accountStatus === 'ACTIVE'
                                ? 'ใช้งานได้ (ACTIVE)'
                                : 'รออนุมัติ (PENDING)'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <GlassButton
                              variant={user.accountStatus === 'PENDING' ? 'blue' : 'ghost'}
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleStatusToggle(user)}
                              icon={<UserCheck className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              {isBusy
                                ? 'กำลังบันทึก...'
                                : user.accountStatus === 'PENDING'
                                  ? 'อนุมัติ (ACTIVE)'
                                  : 'พักสิทธิ์ (PENDING)'}
                            </GlassButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-white/40 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล (ตัวอย่าง)</th>
                    <th className="py-3 px-4 whitespace-nowrap">อีเมลตัวอย่าง</th>
                    <th className="py-3 px-4 whitespace-nowrap">หน่วยงาน</th>
                    <th className="py-3 px-4 whitespace-nowrap">บทบาท</th>
                    <th className="py-3 px-4 whitespace-nowrap">สถานะบัญชี</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">การดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {DEMO_USERS.map((user) => (
                    <tr key={user.id} className="hover:bg-white/60 transition-colors">
                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {user.name}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {user.email}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">{user.department}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {user.roles.join(' · ')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${
                            user.accountStatus === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {user.accountStatus === 'ACTIVE' ? 'ใช้งานได้' : 'รออนุมัติ (PENDING)'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            onShowUnavailableToast('จัดการสิทธิ์ผู้ใช้งาน (เฉพาะ System Admin)')
                          }
                        >
                          จัดการ
                        </GlassButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'departments' && (
        <section className="glass-surface rounded-3xl overflow-hidden" aria-label="หน่วยงานภายใน">
          <div className="px-5 py-4 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {canManageLive
                  ? 'หน่วยงานภายใน (Cloud Firestore)'
                  : 'หน่วยงานภายในตัวอย่าง'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ใช้สำหรับเลือกต้นทาง/ปลายทางเมื่อสร้างคำขอจัดส่ง
              </p>
            </div>
            {canManageLive ? (
              <div className="flex flex-wrap items-center gap-2">
                <GlassButton
                  variant="secondary"
                  size="sm"
                  disabled={seedingAction}
                  onClick={onSeedDepartments}
                  icon={<Database className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />}
                >
                  {seedingAction ? 'กำลังนำเข้า...' : 'นำเข้าหน่วยงานตัวอย่าง'}
                </GlassButton>
                <GlassButton
                  variant="blue"
                  size="sm"
                  disabled={seedingAction}
                  onClick={onSeedSampleDeliveries}
                  icon={<Database className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  {seedingAction ? 'กำลังนำเข้า...' : 'นำเข้าพัสดุทดสอบ (4 รายการ)'}
                </GlassButton>
              </div>
            ) : (
              <GlassButton
                variant="secondary"
                size="sm"
                onClick={() => onShowUnavailableToast('จัดการหน่วยงาน (เฉพาะ System Admin)')}
              >
                เพิ่มหน่วยงาน
              </GlassButton>
            )}
          </div>

          {canManageLive && loadingAdminData ? (
            <div className="p-5">
              <LoadingSkeleton rows={4} />
            </div>
          ) : shownDepartments.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="ยังไม่มีข้อมูลหน่วยงานใน Firestore"
                description="คลิกปุ่ม 'นำเข้าหน่วยงานตัวอย่าง' ด้านบนเพื่อสร้างรายชื่อหน่วยงานเริ่มต้น"
                actionLabel="นำเข้าหน่วยงานตัวอย่าง"
                onAction={onSeedDepartments}
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60">
              {shownDepartments.map((dept) => (
                <div
                  key={dept.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/60 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">{dept.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dept.building}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">{dept.name}</p>
                  </div>
                  <span
                    className={`inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-lg text-xs font-medium border ${
                      dept.active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {dept.active ? 'เปิดรับ-ส่ง' : 'ปิดปรับปรุง'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'roles' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="บทบาทและสิทธิ์">
          {DEMO_ROLES.map((role) => (
            <div key={role.id} className="glass-surface rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">{role.thaiName}</h3>
                <span className="font-mono text-xs text-slate-500">{role.name}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{role.responsibility}</p>
              <div className="pt-2 border-t border-slate-200/60 text-xs text-slate-500">
                ขอบเขตสิทธิ์: {role.samplePermissions.join(' · ')}
              </div>
            </div>
          ))}
        </section>
      )}

      {activeTab === 'audit' && canManageLive && (
        <section className="glass-surface rounded-3xl overflow-hidden" aria-label="Audit Logs">
          <div className="px-5 py-4 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                บันทึกเหตุการณ์ความปลอดภัย (Server Audit Log)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                บันทึกกิจกรรมสำคัญจาก Private API โดยปิดบังข้อมูลส่วนบุคคล (PII Redacted)
              </p>
            </div>
            {onRefreshAuditLogs && (
              <GlassButton
                variant="secondary"
                size="sm"
                onClick={onRefreshAuditLogs}
                icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                รีเฟรช Audit Log
              </GlassButton>
            )}
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="ยังไม่มีรายการ Audit Log ในรอบการทำงานนี้"
                description="เมื่อมีการยืนยันตัวตน สร้างรายการ อัปเดตสถานะ หรือเปลี่ยนแปลงสิทธิ์ บันทึกจะแสดงที่นี่"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-white/40 font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">เวลา (UTC)</th>
                    <th className="py-3 px-4 whitespace-nowrap">เหตุการณ์</th>
                    <th className="py-3 px-4 whitespace-nowrap">บทบาท</th>
                    <th className="py-3 px-4 whitespace-nowrap">ผลลัพธ์</th>
                    <th className="py-3 px-4">สรุปรายการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/60 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {log.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{log.actorRole}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md font-medium border ${
                            log.outcome === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : log.outcome === 'DENIED'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {log.outcome}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'settings' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5" aria-label="ตั้งค่าระบบและสถานะเชื่อมต่อ">
          <div className="glass-surface rounded-3xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                การแสดงผลและมาตรฐานความปลอดภัย
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                มาตรฐาน Closed System, PDPA Level 3 และ Backend RBAC บังคับใช้งานจริงแล้ว
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 border-y border-slate-200/60">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  แสดงประกาศ PDPA ก่อนลงทะเบียน (Level 3)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  คุ้มครองข้อมูลส่วนบุคคลตามระดับความปลอดภัยที่กำหนด
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pdpaNoticePreview}
                aria-label="สลับตัวอย่างการแสดงประกาศ PDPA"
                onClick={() => {
                  const next = !pdpaNoticePreview;
                  setPdpaNoticePreview(next);
                  onShowDemoPreviewToast(
                    'อัปเดตมุมมองการตั้งค่า',
                    `ตั้งค่าการแสดงผล PDPA เป็น "${next ? 'เปิด' : 'ปิด'}"`
                  );
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  pdpaNoticePreview
                    ? 'bg-emerald-500 border-emerald-400'
                    : 'bg-slate-200 border-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    pdpaNoticePreview ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 pb-2">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  รูปแบบปีปฏิทิน (พ.ศ. / ค.ศ.)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  การแสดงผลวันที่ในระบบใช้รูปแบบภาษาไทย (พ.ศ.) เป็นค่าเริ่มต้น
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={buddhistEraPreview}
                aria-label="สลับตัวอย่างรูปแบบปี พ.ศ. หรือ ค.ศ."
                onClick={() => {
                  const next = !buddhistEraPreview;
                  setBuddhistEraPreview(next);
                  onShowDemoPreviewToast(
                    'อัปเดตมุมมองการตั้งค่า',
                    `สลับตัวอย่างรูปแบบปีเป็น ${next ? 'พ.ศ. (2569)' : 'ค.ศ. (2026)'}`
                  );
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  buddhistEraPreview
                    ? 'bg-emerald-500 border-emerald-400'
                    : 'bg-slate-200 border-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    buddhistEraPreview ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                สถาปัตยกรรมระบบปิด (Closed System Security)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ตรวจสอบสถานะการป้องกัน API และโครงสร้างฐานข้อมูล
              </p>
            </div>

            <div className="divide-y divide-slate-200/60 text-xs">
              {[
                {
                  name: 'Closed System Domain Policy',
                  status: 'เฉพาะ @bu.ac.th เท่านั้น',
                  tone: 'text-emerald-700 font-semibold',
                },
                {
                  name: 'Private Backend API (/api/*)',
                  status: 'Token + Server RBAC + Rate Limit',
                  tone: 'text-emerald-700 font-medium',
                },
                {
                  name: 'Firebase Project ID',
                  status: FIREBASE_PROJECT_ID,
                  tone: 'text-slate-800 font-mono',
                },
                {
                  name: 'Cloud Firestore Database ID',
                  status: FIRESTORE_DATABASE_ID,
                  tone: 'text-emerald-700 font-mono font-medium',
                },
                {
                  name: 'Server-side AI Proxy (GEMINI_API_KEY)',
                  status: 'Server Env Only (No Client Key)',
                  tone: 'text-blue-700 font-medium',
                },
              ].map((item) => (
                <div key={item.name} className="py-3 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className={`${item.tone} truncate max-w-[240px] text-right`} title={item.status}>
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
