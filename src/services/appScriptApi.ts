import { auth } from '../firebase';

export type ApiAction =
  | 'auth.me'
  | 'registration.submit'
  | 'staff.lookup'
  | 'deliveries.create'
  | 'deliveries.transition'
  | 'deliveries.assign'
  | 'hub.couriers.list'
  | 'deliveries.proofOfDelivery'
  | 'deliveries.proof.get'
  | 'deliveries.attachment.upload'
  | 'admin.users.list'
  | 'admin.users.update'
  | 'admin.users.linkLine'
  | 'admin.seedSamples'
  | 'admin.departments.list'
  | 'admin.departments.upsert'
  | 'admin.settings.get'
  | 'admin.settings.update'
  | 'admin.auditLogs'
  | 'reports.summary'
  | 'notifications.send';

export interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
  requestId?: string;
}

export interface ServerAuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorRole: string;
  targetPath: string;
  outcome: 'SUCCESS' | 'DENIED' | 'ERROR';
  summary: string;
}

const APPS_SCRIPT_API_URL = import.meta.env.VITE_APPS_SCRIPT_API_URL as string | undefined;

export function isAppsScriptConfigured(): boolean {
  return Boolean(
    APPS_SCRIPT_API_URL && /^https:\/\/script\.google\.com\/macros\/s\//.test(APPS_SCRIPT_API_URL)
  );
}

export function isPrivateApiConfigured(): boolean {
  return true;
}

export async function callPrivateApi<T>(
  action: ApiAction,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี @bu.ac.th ก่อนเรียกใช้งาน');
  }

  const idToken = await user.getIdToken();
  const requestId = crypto.randomUUID();

  // Route to external Apps Script Web App only if explicitly configured;
  // otherwise use the Closed-System Express Private API (/api/rpc).
  if (isAppsScriptConfigured()) {
    const response = await fetch(APPS_SCRIPT_API_URL!, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, idToken, payload, requestId }),
    });
    if (!response.ok) {
      throw new Error(`Private API ตอบกลับ HTTP ${response.status}`);
    }
    const envelope = (await response.json()) as ApiEnvelope<T>;
    if (!envelope.ok) {
      throw new Error(envelope.error?.message || 'Private API request failed');
    }
    return envelope.data as T;
  }

  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, payload, requestId }),
  });

  const envelope = (await response.json().catch(() => ({}))) as ApiEnvelope<T> & {
    error?: string | { code: string; message: string };
    message?: string;
  };

  if (!response.ok || envelope.ok === false) {
    const errMsg =
      (typeof envelope.error === 'object' ? envelope.error?.message : envelope.message) ||
      (typeof envelope.error === 'string' ? envelope.error : '') ||
      `Private API ตอบกลับ HTTP ${response.status}`;
    throw new Error(errMsg);
  }

  return envelope.data as T;
}
