import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Building2,
  BarChart3,
  Database,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Plus,
  Route,
  Settings,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { AppPage, DemoUser, FirestoreUserProfile } from '../../types/delivery';
import { GlassButton } from '../ui/GlassButton';

interface AppShellProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenCreateModal: () => void;
  authReady: boolean;
  authUser: User | null;
  userProfile: FirestoreUserProfile | null;
  isLiveMode: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenRegistration: () => void;
  demoUser: DemoUser;
  pageTitle: string;
  pageDescription: string;
  children: React.ReactNode;
}

interface NavItem {
  id: AppPage;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'ภาพรวมระบบ',
    icon: <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'deliveries',
    label: 'รายการจัดส่ง',
    icon: <Package className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'tracking',
    label: 'ติดตามสถานะ',
    icon: <Route className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'hub',
    label: 'Central Hub',
    icon: <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'reports',
    label: 'รายงานและสถิติ',
    icon: <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'admin',
    label: 'ผู้ดูแลระบบ',
    icon: <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />,
  },
];

export function AppShell({
  currentPage,
  onNavigate,
  onOpenCreateModal,
  authReady,
  authUser,
  userProfile,
  isLiveMode,
  onSignIn,
  onSignOut,
  onOpenRegistration,
  demoUser,
  pageTitle,
  pageDescription,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectNav = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between gap-6">
      <div>
        <div className="px-2 pt-1 pb-6 border-b border-slate-200/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl btn-glass-orange flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                BU Smart Delivery
              </span>
              <span className="block text-xs text-slate-500 whitespace-nowrap">
                {isLiveMode ? 'Firebase Connected' : 'Central Hub · Demo Mode'}
              </span>
            </div>
          </div>
        </div>

        <nav className="mt-5 space-y-1.5" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm whitespace-nowrap transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isActive
                    ? 'bg-white/95 text-slate-900 font-semibold shadow-sm border border-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50 font-medium border border-transparent'
                }`}
              >
                <span className={isActive ? 'text-orange-600' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Auth / Profile Card */}
      <div className="glass-surface-subtle rounded-2xl p-3.5 space-y-3">
        {authUser ? (
          <>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {userProfile?.name || authUser.displayName || 'ผู้ใช้งาน Google'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{authUser.email}</p>
              </div>
            </div>

            {userProfile ? (
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <p className="truncate">{userProfile.department}</p>
                <p className="text-slate-500">
                  บทบาท: <strong className="text-slate-800">{userProfile.role}</strong> ·{' '}
                  {userProfile.accountStatus === 'ACTIVE' ? 'ใช้งานได้' : 'รออนุมัติ'}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenRegistration}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
              >
                ลงทะเบียนโปรไฟล์ผู้ใช้งาน
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 bg-white/80 hover:bg-white border border-slate-200/80 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              <span>ออกจากระบบ</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                <UserCircle2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">{demoUser.name}</p>
                <p className="text-[11px] text-slate-500 truncate">โหมดตัวอย่าง (DEMO)</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              เข้าสู่ระบบด้วยบัญชี Google เพื่อบันทึกและติดตามข้อมูลจริงบน Cloud Firestore
            </p>
            <button
              type="button"
              disabled={!authReady}
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold btn-glass-blue transition-all cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {authReady ? 'เข้าสู่ระบบด้วย Google' : 'กำลังเตรียมระบบ...'}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen p-4">
        <div className="glass-surface rounded-3xl h-full p-4">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 glass-surface border-b border-white/70 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="เปิดเมนูนำทาง"
            className="w-10 h-10 rounded-xl btn-glass-secondary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </button>
          <span className="text-sm font-bold text-slate-900 whitespace-nowrap truncate">
            BU Smart Delivery
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!authUser && (
            <GlassButton variant="blue" size="sm" onClick={onSignIn}>
              เข้าสู่ระบบ
            </GlassButton>
          )}
          <GlassButton
            variant="primary"
            size="sm"
            onClick={onOpenCreateModal}
            icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            สร้างรายการ
          </GlassButton>
        </div>
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-xs flex"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-full p-3">
            <div className="glass-surface rounded-3xl h-full p-4 relative flex flex-col">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="ปิดเมนูนำทาง"
                className="absolute top-4 right-4 p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-900/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex-1 overflow-y-auto pt-1">{renderSidebarContent()}</div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200/70">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                <span>BU Smart Delivery</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <Database className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  {isLiveMode ? 'Cloud Firestore (Live)' : 'ข้อมูลตัวอย่าง (DEMO)'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                {pageTitle}
              </h1>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">{pageDescription}</p>
            </div>

            <div className="hidden lg:flex items-center gap-3 shrink-0">
              {!authUser && (
                <GlassButton
                  variant="secondary"
                  size="md"
                  onClick={onSignIn}
                  icon={<LogIn className="w-4 h-4 text-blue-600" aria-hidden="true" />}
                >
                  เข้าสู่ระบบ Google
                </GlassButton>
              )}
              <GlassButton
                variant="primary"
                size="md"
                onClick={onOpenCreateModal}
                icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                สร้างรายการจัดส่ง
              </GlassButton>
            </div>
          </div>

          {children}
        </main>

        <footer className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-slate-200/60 text-xs text-slate-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>BU Smart Delivery · Firebase Auth + Cloud Firestore</span>
          <span>
            {isLiveMode
              ? 'เชื่อมต่อกับฐานข้อมูล Cloud Firestore แล้ว'
              : 'โหมดดูตัวอย่าง (DEMO) — เข้าสู่ระบบด้วย Google เพื่อใช้งานฐานข้อมูลจริง'}
          </span>
        </footer>
      </div>
    </div>
  );
}
