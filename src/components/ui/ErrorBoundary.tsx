import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { GlassButton } from './GlassButton';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิดในการแสดงผล',
    };
  }

  componentDidCatch() {
    // Do not dump full React trees or user payloads into browser console
    console.error('Application ErrorBoundary intercepted a runtime error.');
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'ระบบพบข้อผิดพลาดในการเชื่อมต่อหรือสิทธิ์การเข้าถึงข้อมูล กรุณารีเฟรชหน้าจอหรือลองใหม่อีกครั้ง';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendlyMessage =
          'โควตาการใช้งาน Firestore รายวันเต็มชั่วคราว ระบบจะรีเซ็ตในวันถัดไป (Midnight Pacific)';
      } else if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'บัญชีปัจจุบันยังไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ (กรุณาตรวจสอบสถานะบัญชีหรือบทบาทกับผู้ดูแลระบบ)';
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-surface rounded-3xl max-w-md w-full p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              เกิดข้อผิดพลาดในการทำงานของระบบ
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{friendlyMessage}</p>
            <div className="pt-2 flex justify-center">
              <GlassButton
                variant="primary"
                onClick={() => window.location.reload()}
                icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
              >
                โหลดหน้าเว็บใหม่
              </GlassButton>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
