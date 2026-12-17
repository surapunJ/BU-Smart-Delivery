import React, { useEffect, useState } from 'react';
import {
  Building2,
  Database,
  LogIn,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
} from 'lucide-react';
import { DEMO_DEPARTMENTS, DEMO_ROLES, DEMO_USERS } from '../data/mockDeliveries';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, FIREBASE_CONFIGURED } from '../firebase';
import { DemoDepartment, FirestoreUserProfile, UserRoleName } from '../types/delivery';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice } from '../components/ui/StatusBadge';
import { EmptyState, LoadingSkeleton } from '../components/ui/ViewStates';
import { callPrivateApi, ServerAuditLogEntry } from '../services/appScriptApi';
import { linkLineUser } from '../modules/admin/adminService';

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
  auditLogs?: ServerAuditLogEntry[];
  loadingAdminData?: boolean;
  seedingAction?: boolean;
  onSignIn: () => void;
  onRefreshAuditLogs?: () => Promise<void>;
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
  auditLogs = [],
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
  const [liveSettings, setLiveSettings] = useState({ notificationsEnabled: false, maintenanceMode: false });
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [lineIdDrafts, setLineIdDrafts] = useState<Record<string, string>>({});
  const [localDepartments, setLocalDepartments] = useState(departments);
  const [departmentDraft, setDepartmentDraft] = useState({ code: '', name: '', building: '' });
  const [savingDepartment, setSavingDepartment] = useState(false);
  const [linkingLineUid, setLinkingLineUid] = useState<string | null>(null);

  const canManageLive = isLiveMode && isAdmin;
  const shownDepartments = canManageLive ? localDepartments : DEMO_DEPARTMENTS;

  useEffect(() => { setLocalDepartments(departments); }, [departments]);

  const saveDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = departmentDraft.code.trim().toUpperCase();
    const name = departmentDraft.name.trim();
    const building = departmentDraft.building.trim();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code) || !name || !building) {
      onShowDemoPreviewToast('ข้อมูลหน่วยงานไม่ครบ', 'กรุณากรอกรหัส ชื่อ และอาคารให้ถูกต้อง');
      return;
    }
    const id = code.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    setSavingDepartment(true);
    try {
      await callPrivateApi('admin.departments.upsert', { id, code, name, building, active: true });
      setLocalDepartments(prev => { const next = prev.filter(item => item.id !== id); return [...next, { id, code, name, building, active: true }].sort((a,b) => a.code.localeCompare(b.code)); });
      setDepartmentDraft({ code: '', name: '', building: '' });
      onShowDemoPreviewToast('บันทึกหน่วยงานแล้ว', `${name} ถูกบันทึกผ่าน Private API`);
    } catch (error) { onShowDemoPreviewToast('บันทึกหน่วยงานไม่สำเร็จ', error instanceof Error ? error.message : 'เกิดข้อผิดพลาด'); }
    finally { setSavingDepartment(false); }
  };

  const toggleDepartment = async (dept: DemoDepartment) => {
    try {
      await callPrivateApi('admin.departments.upsert', { id: dept.id, code: dept.code, name: dept.name, building: dept.building, active: !dept.active });
      setLocalDepartments(prev => prev.map(item => item.id === dept.id ? { ...item, active: !item.active } : item));
    } catch (error) { onShowDemoPreviewToast('เปลี่ยนสถานะหน่วยงานไม่สำเร็จ', error instanceof Error ? error.message : 'เกิดข้อผิดพลาด'); }
  };

  useEffect(() => {
    if (!canManageLive || activeTab !== 'settings') return;
    setSettingsBusy(true); setSettingsError('');
    callPrivateApi<typeof liveSettings>('admin.settings.get').then(setLiveSettings)
      .catch(error => setSettingsError(error instanceof Error ? error.message : 'โหลดการตั้งค่าไม่สำเร็จ'))
      .finally(() => setSettingsBusy(false));
  }, [canManageLive, activeTab]);

  const saveLiveSettings = async (patch: Partial<typeof liveSettings>) => {
    const next = { ...liveSettings, ...patch };
    setSettingsBusy(true); setSettingsError('');
    try {
      await callPrivateApi('admin.settings.update', next);
      setLiveSettings(next);
      onShowDemoPreviewToast('บันทึกการตั้งค่าแล้ว', 'บันทึกการตั้งค่าระบบผ่าน Private API เรียบร้อย');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'บันทึกการตั้งค่าไม่สำเร็จ');
    } finally { setSettingsBusy(false); }
  };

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
            icon: <UserCheck className="w-4 h-4" aria-hidden="true" />,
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
          title="ผู้ดูแลระบบ (System Admin · Cloud Firestore Live)"
          description="คุณสามารถอนุมัติคำขอลงทะเบียน ปรับบทบาทผู้ใช้งาน นำเข้าข้อมูลหน่วยงานเริ่มต้น และตรวจสอบสถานะการเชื่อมต่อ Firebase ได้จากหน้านี้"
        />
      ) : isLiveMode ? (
        <DemoNotice
          tone="amber"
          title="จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (System Admin)"
          description="บัญชีปัจจุบันไม่มีสิทธิ์ System Admin ในการแก้ไขผู้ใช้งานหรือหน่วยงานบน Firestore (กำลังแสดงข้อมูลตัวอย่าง UI Preview)"
        />
      ) : (
        <DemoNotice
          title="ตัวอย่างหน้าจอผู้ดูแลระบบ (Demo UI Preview)"
          description="เข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบผ่าน Google เพื่ออนุมัติคำขอลงทะเบียนและจัดการข้อมูลจริงบน Cloud Firestore"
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
                  ? 'ผู้ใช้งานในระบบ (Cloud Firestore)'
                  : 'รายชื่อผู้ใช้งานตัวอย่าง (DEMO)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {canManageLive
                  ? 'กำหนดบทบาทและอนุมัติบัญชีผู้ใช้งานเป็น ACTIVE เพื่อเปิดสิทธิ์ตามหน้าที่'
                  : 'ข้อมูลสมมติสำหรับออกแบบตารางอนุมัติคำขอลงทะเบียน'}
              </p>
            </div>
            <p className="max-w-xs text-right text-[11px] text-slate-500">ทะเบียนบุคลากรถูกตรวจสอบแบบรายอีเมลผ่าน Backend ระหว่างลงทะเบียน โดยไม่เปิดรายชื่อทั้งมหาวิทยาลัยให้ผู้ใช้ทั่วไป</p>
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
                  description="เมื่อผู้ใช้เข้าสู่ระบบด้วย Google และลงทะเบียนโปรไฟล์ ข้อมูลจะปรากฏในตารางนี้"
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
                      <th className="py-3 px-4 whitespace-nowrap">LINE User ID</th>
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
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <input aria-label={`LINE User ID ของ ${user.name}`} value={lineIdDrafts[user.uid] || ''} onChange={e => setLineIdDrafts(prev => ({ ...prev, [user.uid]: e.target.value }))} placeholder="U + 32 ตัวอักษร" className="w-36 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-mono" />
                              <button type="button" disabled={linkingLineUid === user.uid || !lineIdDrafts[user.uid]} onClick={async () => { setLinkingLineUid(user.uid); try { await linkLineUser(user.uid, lineIdDrafts[user.uid].trim()); onShowDemoPreviewToast('เชื่อม LINE แล้ว', `บันทึก LINE User ID ให้ ${user.name} แล้ว`); } catch (error) { onShowDemoPreviewToast('เชื่อม LINE ไม่สำเร็จ', error instanceof Error ? error.message : 'เกิดข้อผิดพลาด'); } finally { setLinkingLineUid(null); } }} className="rounded-lg bg-emerald-50 px-2 py-1.5 text-[10px] font-semibold text-emerald-700 disabled:opacity-40">{linkingLineUid === user.uid ? '…' : 'บันทึก'}</button>
                            </div>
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
                    <th className="py-3 px-4 whitespace-nowrap">บทบาท (Demo)</th>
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
                          {user.accountStatus === 'ACTIVE'
                            ? 'ใช้งานได้ (Demo)'
                            : 'รออนุมัติ (PENDING)'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            onShowUnavailableToast(
                              user.accountStatus === 'PENDING'
                                ? 'อนุมัติคำขอลงทะเบียนผู้ใช้ (ต้องเข้าสู่ระบบ Admin)'
                                : 'แก้ไขบทบาทผู้ใช้งาน (ต้องเข้าสู่ระบบ Admin)'
                            )
                          }
                        >
                          {user.accountStatus === 'PENDING' ? 'อนุมัติ (Demo)' : 'จัดการ (Demo)'}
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
                  : 'หน่วยงานภายในตัวอย่าง (DEMO)'}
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
                  {seedingAction ? 'กำลังนำเข้า...' : 'นำเข้าพัสดุทดสอบ (3 รายการ)'}
                </GlassButton>
              </div>
            ) : (
              <GlassButton
                variant="secondary"
                size="sm"
                onClick={() => onShowUnavailableToast('จัดการหน่วยงาน (ต้องเข้าสู่ระบบ Admin)')}
              >
                เพิ่มหน่วยงาน (Demo)
              </GlassButton>
            )}
          </div>

          {canManageLive && (
            <form onSubmit={saveDepartment} className="px-5 py-4 border-b border-slate-200/70 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input value={departmentDraft.code} onChange={e => setDepartmentDraft(prev => ({ ...prev, code: e.target.value }))} placeholder="รหัสหน่วยงาน" maxLength={32} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <input value={departmentDraft.name} onChange={e => setDepartmentDraft(prev => ({ ...prev, name: e.target.value }))} placeholder="ชื่อหน่วยงาน" maxLength={120} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <input value={departmentDraft.building} onChange={e => setDepartmentDraft(prev => ({ ...prev, building: e.target.value }))} placeholder="อาคาร" maxLength={100} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <GlassButton type="submit" variant="blue" size="sm" disabled={savingDepartment}>{savingDepartment ? 'กำลังบันทึก…' : 'เพิ่ม/บันทึกหน่วยงาน'}</GlassButton>
            </form>
          )}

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
                  {canManageLive && (
                    <button type="button" onClick={() => void toggleDepartment(dept)} className="self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50">{dept.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}</button>
                  )}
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
        <section className="glass-surface rounded-3xl overflow-hidden" aria-label="บันทึก Audit Log">
          <div className="px-5 py-4 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Server Audit Log (Closed System)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                บันทึกเหตุการณ์สำคัญและผลการตรวจสอบสิทธิ์ฝั่ง Backend โดยไม่เปิดเผยข้อมูลส่วนบุคคล
              </p>
            </div>
            {onRefreshAuditLogs && (
              <GlassButton variant="secondary" size="sm" onClick={() => void onRefreshAuditLogs()}>
                รีเฟรช Audit Log
              </GlassButton>
            )}
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="ยังไม่มีรายการ Audit Log"
                description="กิจกรรมสำคัญที่ผ่าน Private API จะแสดงในตารางนี้"
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-white/60 transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">{log.action}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          log.outcome === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700'
                            : log.outcome === 'DENIED'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {log.outcome}
                      </span>
                      <span className="text-slate-500">{log.actorRole}</span>
                    </div>
                    <p className="text-slate-600">{log.summary}</p>
                  </div>
                  <div className="text-slate-400 font-mono shrink-0">{log.timestamp}</div>
                </div>
              ))}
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
                สวิตช์ด้านล่างเป็นตัวอย่างมุมมองเท่านั้น ต้องตรวจสอบประกาศ PDPA และ Firestore Rules ก่อนใช้งานจริง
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
                    `ตั้งค่าการแสดงผล PDPA ในตัวอย่างเป็น "${next ? 'เปิด' : 'ปิด'}"`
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
                สถานะการเชื่อมต่อระบบ (Closed System & Firebase)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ตรวจสอบโปรเจกต์ Firebase และความพร้อมของ Private API ฝั่งเซิร์ฟเวอร์
              </p>
            </div>

            <div className="divide-y divide-slate-200/60 text-xs">
              {[
                {
                  name: 'Firebase Project ID',
                  status: FIREBASE_CONFIGURED ? FIREBASE_PROJECT_ID : 'ยังไม่ได้ตั้งค่า BU Firebase',
                  tone: 'text-slate-800 font-mono',
                },
                {
                  name: 'Cloud Firestore Database ID',
                  status: FIRESTORE_DATABASE_ID,
                  tone: 'text-emerald-700 font-mono font-medium',
                },
                {
                  name: 'Private API & Domain Gate (@bu.ac.th)',
                  status: isLiveMode ? 'ยืนยันตัวตนและโทเค็นฝั่ง Server แล้ว' : 'รอเข้าสู่ระบบ @bu.ac.th',
                  tone: isLiveMode ? 'text-emerald-700 font-medium' : 'text-blue-700',
                },
                {
                  name: 'Server-Side AI Proxy (/api/ai/*)',
                  status: 'จำกัดเฉพาะ Staff/Admin · อ่าน Key จาก Server Env',
                  tone: 'text-blue-700',
                },
                {
                  name: 'LINE Messaging API Proxy',
                  status: 'พร้อมผูก LINE User ID โดย System Admin',
                  tone: 'text-slate-600',
                },
              ].map((item) => (
                <div key={item.name} className="py-3 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className={`${item.tone} truncate max-w-[220px] text-right`} title={item.status}>
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {canManageLive && (
            <div className="glass-surface rounded-3xl p-5 space-y-4 lg:col-span-2">
              <div><h3 className="font-bold text-slate-900">การตั้งค่าระบบจริง (Private API)</h3><p className="text-xs text-slate-500 mt-1">บันทึกลง Firestore ผ่าน Backend โดยตรวจสอบสิทธิ์ System Admin</p></div>
              {settingsError && <p role="alert" className="text-xs text-red-600">{settingsError}</p>}
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-sm"><span>เปิดการแจ้งเตือน LINE</span><input type="checkbox" checked={liveSettings.notificationsEnabled} disabled={settingsBusy} onChange={e => void saveLiveSettings({ notificationsEnabled: e.target.checked })}/></label>
                <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-sm"><span>โหมดปิดปรับปรุงระบบ</span><input type="checkbox" checked={liveSettings.maintenanceMode} disabled={settingsBusy} onChange={e => void saveLiveSettings({ maintenanceMode: e.target.checked })}/></label>
              </div>
              {settingsBusy && <p className="text-xs text-slate-400">กำลังติดต่อ Private API…</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
