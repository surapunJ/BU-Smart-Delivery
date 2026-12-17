import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ClosedSystemGate } from './components/auth/ClosedSystemGate';
import { AppShell } from './components/layout/AppShell';
import { CreateDeliveryModal } from './components/modals/CreateDeliveryModal';
import { RegistrationModal } from './components/modals/RegistrationModal';
import { StatusUpdateModal } from './components/modals/StatusUpdateModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { DEMO_CURRENT_USER, DEMO_DEPARTMENTS } from './data/mockDeliveries';
import { auth, googleProvider, isUniversityEmail } from './firebase';
import { AdminPage } from './pages/AdminPage';
import { CentralHubPage } from './pages/CentralHubPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { ReportsPage } from './pages/ReportsPage';
import { TrackingDetailPage } from './pages/TrackingDetailPage';
import { ServerAuditLogEntry } from './services/appScriptApi';
import {
  createFirestoreDelivery,
  fetchAdminAuditLogs,
  fetchAllUsersForAdmin,
  fetchDepartmentsFromFirestore,
  fetchUserProfile,
  isBootstrapAdminEmail,
  isStaffOrAdminProfile,
  registerUserProfile,
  seedSampleDeliveriesForTesting,
  seedStarterDepartments,
  ServerSessionInfo,
  subscribeLiveDeliveries,
  updateFirestoreDeliveryStatus,
  updateUserRoleOrStatus,
  verifyClosedSystemSession,
} from './services/firestoreDeliveryService';
import {
  AppPage,
  CreateDeliveryFormInput,
  DeliveryRecord,
  DeliveryState,
  DemoDepartment,
  FirestoreUserProfile,
  ToastItem,
  ToastTone,
  UserRoleName,
} from './types/delivery';
import { DELIVERY_STATUS_META } from './utils/deliveryLogic';

const PAGE_METADATA: Record<AppPage, { title: string; description: string }> = {
  dashboard: {
    title: 'ภาพรวมระบบรับ-ส่งเอกสารและสิ่งของ',
    description: 'ติดตามปริมาณงานและสถานะการจัดส่งผ่านจุดรับ-ส่งส่วนกลาง (Central Hub)',
  },
  deliveries: {
    title: 'รายการจัดส่งทั้งหมด',
    description: 'ค้นหา กรองสถานะ และตรวจสอบรายละเอียดรายการจัดส่งระหว่างหน่วยงาน',
  },
  tracking: {
    title: 'ติดตามสถานะการจัดส่ง',
    description: 'ตรวจสอบข้อมูลผู้ส่ง ผู้รับ QR Code หลักฐานรับมอบ และเส้นทางลำดับเวลา',
  },
  hub: {
    title: 'พื้นที่ปฏิบัติงาน Central Hub',
    description: 'รับเข้า คัดแยก มอบหมาย และจัดรอบนำส่งของเจ้าหน้าที่ส่วนกลาง',
  },
  reports: {
    title: 'รายงานและสถิติ',
    description: 'สรุปปริมาณงาน สถานะ และหน่วยงานปลายทางตามช่วงวันที่ (System Admin)',
  },
  admin: {
    title: 'พื้นที่ผู้ดูแลระบบ',
    description: 'จัดการผู้ใช้งาน หน่วยงาน บทบาท Audit Log และการตั้งค่าระบบปิด',
  },
};

function formatFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const noEmails = raw.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]');
  if (noEmails.includes('permission') || noEmails.includes('PERMISSION_DENIED')) {
    return 'ไม่มีสิทธิ์เข้าถึงหรือแก้ไขข้อมูลส่วนนี้ กรุณาตรวจสอบบทบาทบัญชีของคุณ';
  }
  if (noEmails.includes('quota') || noEmails.includes('RESOURCE_EXHAUSTED')) {
    return 'โควต้าการใช้งานฐานข้อมูลเต็มชั่วคราว กรุณาลองใหม่อีกครั้ง';
  }
  if (noEmails.includes('popup-closed-by-user')) {
    return 'ยกเลิกการเข้าสู่ระบบด้วย Google';
  }
  if (noEmails.includes('popup-blocked')) {
    return 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ กรุณาอนุญาต Pop-up แล้วลองใหม่';
  }
  return noEmails;
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');

  // Closed-System Auth & Server Session state
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authRejectMessage, setAuthRejectMessage] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [serverSession, setServerSession] = useState<ServerSessionInfo | null>(null);
  const [userProfile, setUserProfile] = useState<FirestoreUserProfile | null>(null);
  const [registrationModalOpen, setRegistrationModalOpen] = useState(false);
  const [submittingRegistration, setSubmittingRegistration] = useState(false);

  // Live Firestore state
  const [liveDeliveries, setLiveDeliveries] = useState<DeliveryRecord[]>([]);
  const [loadingLiveDeliveries, setLoadingLiveDeliveries] = useState(false);
  const [liveDepartments, setLiveDepartments] = useState<DemoDepartment[]>([]);
  const [liveUsers, setLiveUsers] = useState<FirestoreUserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<ServerAuditLogEntry[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // UI controls & modal state
  const [selectedTrackingNo, setSelectedTrackingNo] = useState<string>('');
  const [deliveriesFilter, setDeliveriesFilter] = useState<DeliveryState | 'ALL'>('ALL');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [statusModalTarget, setStatusModalTarget] = useState<DeliveryRecord | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [seedingAction, setSeedingAction] = useState(false);
  const [eventRefreshToken, setEventRefreshToken] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const tracking = new URLSearchParams(window.location.search).get('tracking');
    if (tracking) {
      setSelectedTrackingNo(tracking);
      setCurrentPage('tracking');
    }
  }, []);

  const isAuthorizedUser = Boolean(
    authUser && authUser.emailVerified && isUniversityEmail(authUser.email) && serverSession
  );

  const isAdmin = Boolean(
    isAuthorizedUser &&
      (serverSession?.isAdmin ||
        isBootstrapAdminEmail(authUser?.email) ||
        (userProfile?.role === 'System Admin' && userProfile?.accountStatus === 'ACTIVE'))
  );
  const isStaffOrAdmin = Boolean(
    isAuthorizedUser &&
      (serverSession?.isStaffOrAdmin || isStaffOrAdminProfile(authUser, userProfile))
  );
  const resolvedRole: UserRoleName | null =
    userProfile?.role ??
    serverSession?.role ??
    (isBootstrapAdminEmail(authUser?.email) ? 'System Admin' : null);
  const activeDepartments = liveDepartments.length > 0 ? liveDepartments : DEMO_DEPARTMENTS;

  const pushToast = useCallback((tone: ToastTone, title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 1. Observe Firebase Authentication & enforce @bu.ac.th Closed System Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthUser(null);
        setServerSession(null);
        setUserProfile(null);
        setLiveDeliveries([]);
        setLiveUsers([]);
        setLiveDepartments([]);
        setAuditLogs([]);
        setRegistrationModalOpen(false);
        setSelectedTrackingNo('');
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified || !isUniversityEmail(user.email)) {
        await signOut(auth).catch(() => {});
        setAuthUser(null);
        setServerSession(null);
        setAuthRejectMessage(
          'ระบบปิดอนุญาตให้เข้าใช้งานเฉพาะบัญชีอีเมลมหาวิทยาลัยกรุงเทพ (@bu.ac.th) ที่ยืนยันตัวตนแล้วเท่านั้น'
        );
        setAuthReady(true);
        return;
      }

      setAuthRejectMessage(null);
      setAuthUser(user);

      try {
        const [sessionInfo, profile, depts] = await Promise.all([
          verifyClosedSystemSession(),
          fetchUserProfile(user.uid),
          fetchDepartmentsFromFirestore().catch(() => []),
        ]);

        setServerSession(sessionInfo);
        setUserProfile(profile);
        setLiveDepartments(depts);
        if (!profile) {
          setRegistrationModalOpen(true);
        }
      } catch (err) {
        await signOut(auth).catch(() => {});
        setAuthUser(null);
        setServerSession(null);
        setAuthRejectMessage(formatFriendlyError(err));
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Subscribe to live deliveries only when server-verified @bu.ac.th session exists
  useEffect(() => {
    if (!authReady || !isAuthorizedUser || !authUser) {
      return;
    }

    setLoadingLiveDeliveries(true);
    const unsubscribe = subscribeLiveDeliveries(
      authUser,
      userProfile,
      (items) => {
        setLiveDeliveries(items);
        setLoadingLiveDeliveries(false);
        setSelectedTrackingNo((prev) => {
          if (items.length === 0) return prev;
          if (!prev || !items.some((d) => d.trackingNo === prev)) {
            return items[0].trackingNo;
          }
          return prev;
        });
      },
      (err) => {
        setLoadingLiveDeliveries(false);
        pushToast('error', 'ไม่สามารถซิงค์ข้อมูลจาก Firestore', formatFriendlyError(err));
      }
    );

    return () => unsubscribe();
  }, [authReady, isAuthorizedUser, authUser, userProfile, pushToast]);

  // 3. Load Admin directory & audit logs via Private API when Admin opens Admin page
  const refreshAdminData = useCallback(async () => {
    if (!isAuthorizedUser || !isAdmin) return;
    setLoadingAdminData(true);
    try {
      const [usersList, deptsList, logsList] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchDepartmentsFromFirestore(),
        fetchAdminAuditLogs(),
      ]);
      setLiveUsers(usersList);
      setLiveDepartments(deptsList);
      setAuditLogs(logsList);
    } catch (err) {
      pushToast('error', 'ไม่สามารถโหลดข้อมูลผู้ดูแลระบบได้', formatFriendlyError(err));
    } finally {
      setLoadingAdminData(false);
    }
  }, [isAuthorizedUser, isAdmin, pushToast]);

  useEffect(() => {
    if (currentPage === 'admin' && isAuthorizedUser && isAdmin) {
      void refreshAdminData();
    }
  }, [currentPage, isAuthorizedUser, isAdmin, refreshAdminData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthRejectMessage(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!isUniversityEmail(result.user.email) || !result.user.emailVerified) {
        await signOut(auth);
        setAuthRejectMessage(
          'ระบบปิดอนุญาตให้เข้าใช้งานเฉพาะบัญชีอีเมลมหาวิทยาลัยกรุงเทพ (@bu.ac.th) เท่านั้น'
        );
        return;
      }
      pushToast(
        'success',
        'เข้าสู่ระบบด้วย Google สำเร็จ',
        `ยืนยันบัญชี ${result.user.displayName || 'ผู้ใช้งานมหาวิทยาลัย'} เรียบร้อยแล้ว`
      );
    } catch (err) {
      pushToast('error', 'เข้าสู่ระบบไม่สำเร็จ', formatFriendlyError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      pushToast('info', 'ออกจากระบบแล้ว', 'ปิดเซสชันการใช้งานอย่างปลอดภัย');
    } catch (err) {
      pushToast('error', 'ออกจากระบบไม่สำเร็จ', formatFriendlyError(err));
    }
  };

  const handleRegisterProfile = async (name: string, department: string) => {
    if (!authUser) return;
    setSubmittingRegistration(true);
    try {
      const created = await registerUserProfile(authUser, name, department);
      const refreshedSession = await verifyClosedSystemSession();
      setUserProfile(created);
      setServerSession(refreshedSession);
      setRegistrationModalOpen(false);
      pushToast(
        'success',
        'ลงทะเบียนโปรไฟล์สำเร็จ',
        created.accountStatus === 'ACTIVE'
          ? `เปิดใช้งานสิทธิ์ ${created.role} เรียบร้อยแล้ว`
          : 'บันทึกโปรไฟล์ในสถานะ PENDING เรียบร้อยแล้ว'
      );
      if (isAdmin) {
        void refreshAdminData();
      }
    } catch (err) {
      pushToast('error', 'ลงทะเบียนไม่สำเร็จ', formatFriendlyError(err));
    } finally {
      setSubmittingRegistration(false);
    }
  };

  const handleSelectTracking = (trackingNo: string) => {
    setSelectedTrackingNo(trackingNo);
    setCurrentPage('tracking');
  };

  const handleGoToDeliveries = (statusFilter: DeliveryState | 'ALL' = 'ALL') => {
    setDeliveriesFilter(statusFilter);
    setCurrentPage('deliveries');
  };

  const handleShowUnavailableToast = (featureName: string) => {
    pushToast(
      'info',
      'ฟีเจอร์เตรียมเปิดใช้งานในเฟสถัดไป',
      `ฟีเจอร์ "${featureName}" อยู่ระหว่างเตรียมการเชื่อมต่อเพิ่มเติม`
    );
  };

  const handleSubmitDelivery = async (input: CreateDeliveryFormInput) => {
    if (!authUser) return;
    setSubmittingAction(true);
    try {
      const trackingNo = await createFirestoreDelivery(authUser, userProfile, input);
      setSelectedTrackingNo(trackingNo);
      pushToast(
        'success',
        `สร้างรายการ ${trackingNo} สำเร็จ`,
        'ตรวจสอบสิทธิ์ผ่าน Private API และบันทึกลง Cloud Firestore เรียบร้อยแล้ว'
      );
    } catch (err) {
      pushToast('error', 'บันทึกรายการไม่สำเร็จ', formatFriendlyError(err));
      throw err;
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleConfirmStatus = async (
    delivery: DeliveryRecord,
    nextState: DeliveryState,
    remark: string
  ) => {
    if (!authUser) return;
    const statusLabel = DELIVERY_STATUS_META[nextState].label;
    setSubmittingAction(true);
    try {
      await updateFirestoreDeliveryStatus(delivery, authUser, userProfile, nextState, remark);
      setEventRefreshToken((t) => t + 1);
      pushToast(
        'success',
        `อัปเดตสถานะเป็น "${statusLabel}" แล้ว`,
        `บันทึกการเปลี่ยนแปลงของ ${delivery.trackingNo} ผ่าน Private API เรียบร้อย`
      );
    } catch (err) {
      pushToast('error', 'อัปเดตสถานะไม่สำเร็จ', formatFriendlyError(err));
      throw err;
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleUpdateUser = async (
    uid: string,
    role: UserRoleName,
    accountStatus: 'ACTIVE' | 'PENDING'
  ) => {
    if (!authUser) return;
    try {
      await updateUserRoleOrStatus(uid, role, accountStatus);
      setLiveUsers((prev) =>
        prev.map((u) => (u.uid === uid ? { ...u, role, accountStatus } : u))
      );
      if (uid === authUser.uid) {
        setUserProfile((prev) => (prev ? { ...prev, role, accountStatus } : prev));
      }
      const latestLogs = await fetchAdminAuditLogs().catch(() => auditLogs);
      setAuditLogs(latestLogs);
      pushToast(
        'success',
        'อัปเดตสิทธิ์ผู้ใช้งานแล้ว',
        `บันทึกบทบาท ${role} (${accountStatus}) ผ่าน Backend RBAC เรียบร้อย`
      );
    } catch (err) {
      pushToast('error', 'อัปเดตสิทธิ์ไม่สำเร็จ', formatFriendlyError(err));
    }
  };

  const handleSeedDepartments = async () => {
    setSeedingAction(true);
    try {
      const added = await seedStarterDepartments();
      const [refreshed, latestLogs] = await Promise.all([
        fetchDepartmentsFromFirestore(),
        fetchAdminAuditLogs().catch(() => auditLogs),
      ]);
      setLiveDepartments(refreshed);
      setAuditLogs(latestLogs);
      pushToast(
        'success',
        added > 0 ? `นำเข้าหน่วยงานเริ่มต้น ${added} แห่งแล้ว` : 'มีข้อมูลหน่วยงานครบอยู่แล้ว',
        'โหลดข้อมูลหน่วยงานจาก Cloud Firestore เรียบร้อย'
      );
    } catch (err) {
      pushToast('error', 'นำเข้าหน่วยงานไม่สำเร็จ', formatFriendlyError(err));
    } finally {
      setSeedingAction(false);
    }
  };

  const handleSeedSampleDeliveries = async () => {
    if (!authUser) return;
    setSeedingAction(true);
    try {
      const count = await seedSampleDeliveriesForTesting(authUser, userProfile);
      const latestLogs = await fetchAdminAuditLogs().catch(() => auditLogs);
      setAuditLogs(latestLogs);
      pushToast(
        'success',
        `สร้างรายการทดสอบ ${count} รายการใน Firestore แล้ว`,
        'รายการจะซิงค์ขึ้นหน้าจอโดยอัตโนมัติ'
      );
    } catch (err) {
      pushToast('error', 'สร้างรายการทดสอบไม่สำเร็จ', formatFriendlyError(err));
    } finally {
      setSeedingAction(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-surface rounded-3xl px-8 py-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">BU Smart Delivery</p>
          <p className="text-xs text-slate-500">กำลังตรวจสอบเซสชันระบบปิด (@bu.ac.th)...</p>
        </div>
      </div>
    );
  }

  if (!isAuthorizedUser || !authUser) {
    return (
      <>
        <ClosedSystemGate
          signingIn={signingIn}
          rejectMessage={authRejectMessage}
          onSignIn={handleSignIn}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const meta = PAGE_METADATA[currentPage];
  const defaultSenderName =
    userProfile?.name || authUser.displayName || DEMO_CURRENT_USER.name;

  return (
    <>
      <AppShell
        currentPage={currentPage}
        onNavigate={(page) => {
          if (page === 'deliveries') setDeliveriesFilter('ALL');
          setCurrentPage(page);
        }}
        onOpenCreateModal={() => setCreateModalOpen(true)}
        authReady={authReady}
        authUser={authUser}
        userProfile={userProfile}
        isLiveMode={isAuthorizedUser}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenRegistration={() => setRegistrationModalOpen(true)}
        demoUser={DEMO_CURRENT_USER}
        pageTitle={meta.title}
        pageDescription={meta.description}
      >
        {currentPage === 'dashboard' && (
          <DashboardPage
            deliveries={liveDeliveries}
            isLiveMode
            isAdmin={isAdmin}
            loadingDeliveries={loadingLiveDeliveries}
            seedingSamples={seedingAction}
            onSignIn={handleSignIn}
            onSeedSampleDeliveries={handleSeedSampleDeliveries}
            onOpenCreateModal={() => setCreateModalOpen(true)}
            onSelectTracking={handleSelectTracking}
            onGoToDeliveries={handleGoToDeliveries}
            onGoToHub={() => setCurrentPage('hub')}
          />
        )}

        {currentPage === 'deliveries' && (
          <DeliveriesPage
            key={deliveriesFilter}
            deliveries={liveDeliveries}
            initialStatusFilter={deliveriesFilter}
            isLiveMode
            isStaffOrAdmin={isStaffOrAdmin}
            isAdmin={isAdmin}
            currentUid={authUser.uid}
            loadingDeliveries={loadingLiveDeliveries}
            onOpenCreateModal={() => setCreateModalOpen(true)}
            onSelectTracking={handleSelectTracking}
            onOpenStatusModal={setStatusModalTarget}
            onGoToReports={() => setCurrentPage('reports')}
          />
        )}

        {currentPage === 'tracking' && (
          <TrackingDetailPage
            deliveries={liveDeliveries}
            selectedTrackingNo={selectedTrackingNo}
            isLiveMode
            isStaffOrAdmin={isStaffOrAdmin}
            currentUid={authUser.uid}
            currentEmail={authUser.email ?? undefined}
            userRole={resolvedRole}
            eventRefreshToken={eventRefreshToken}
            onSelectTrackingNo={setSelectedTrackingNo}
            onOpenStatusModal={setStatusModalTarget}
            onBackToDeliveries={() => setCurrentPage('deliveries')}
            onProofDelivered={() => {
              setEventRefreshToken((t) => t + 1);
              pushToast('success', 'ยืนยันรับรายการสำเร็จ', 'บันทึกหลักฐานการรับมอบแล้ว');
            }}
          />
        )}

        {currentPage === 'hub' && (
          <CentralHubPage
            deliveries={liveDeliveries}
            isLiveMode
            isStaffOrAdmin={isStaffOrAdmin}
            userRole={resolvedRole}
            currentUid={authUser.uid}
            onSignIn={handleSignIn}
            onSelectTracking={handleSelectTracking}
            onOpenStatusModal={setStatusModalTarget}
          />
        )}

        {currentPage === 'reports' && <ReportsPage isAdmin={isAdmin} />}

        {currentPage === 'admin' && (
          <AdminPage
            isLiveMode
            isAdmin={isAdmin}
            departments={activeDepartments}
            liveUsers={liveUsers}
            auditLogs={auditLogs}
            loadingAdminData={loadingAdminData}
            seedingAction={seedingAction}
            onSignIn={handleSignIn}
            onRefreshAuditLogs={refreshAdminData}
            onUpdateUser={handleUpdateUser}
            onSeedDepartments={handleSeedDepartments}
            onSeedSampleDeliveries={handleSeedSampleDeliveries}
            onShowDemoPreviewToast={(title, message) => pushToast('info', title, message)}
            onShowUnavailableToast={handleShowUnavailableToast}
          />
        )}
      </AppShell>

      <CreateDeliveryModal
        open={createModalOpen}
        isLiveMode
        defaultSenderName={defaultSenderName}
        departments={activeDepartments}
        submitting={submittingAction}
        onClose={() => setCreateModalOpen(false)}
        onSubmitDelivery={handleSubmitDelivery}
      />

      <StatusUpdateModal
        delivery={statusModalTarget}
        isLiveMode
        isStaffOrAdmin={isStaffOrAdmin}
        userRole={resolvedRole}
        currentUid={authUser.uid}
        submitting={submittingAction}
        onClose={() => setStatusModalTarget(null)}
        onConfirmStatus={handleConfirmStatus}
      />

      <RegistrationModal
        open={registrationModalOpen}
        userEmail={authUser.email ?? ''}
        defaultName={authUser.displayName ?? ''}
        departments={activeDepartments}
        isBootstrapAdmin={isBootstrapAdminEmail(authUser.email)}
        submitting={submittingRegistration}
        onClose={() => setRegistrationModalOpen(false)}
        onSubmit={handleRegisterProfile}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
