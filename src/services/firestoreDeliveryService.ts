import { User } from 'firebase/auth';
import {
  collection,
  doc,
  where,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  or,
  query,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { DEMO_DEPARTMENTS } from '../data/mockDeliveries';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  isUniversityEmail,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  CreateDeliveryFormInput,
  DeliveryEvent,
  DeliveryItemType,
  DeliveryRecord,
  DeliveryState,
  DemoDepartment,
  FirestoreUserProfile,
  UserRoleName,
} from '../types/delivery';
import { getAllowedNextStatesForRole } from '../utils/deliveryLogic';
import { callPrivateApi, ServerAuditLogEntry } from './appScriptApi';
import { BLUEPRINT_BOUNDS, clampText } from '../utils/payloadConstraints';

export interface ServerSessionInfo {
  uid: string;
  email: string;
  name: string;
  department: string;
  role: UserRoleName;
  accountStatus: 'ACTIVE' | 'PENDING';
  registered: boolean;
  isAdmin: boolean;
  isStaffOrAdmin: boolean;
}

export function verifyClosedSystemSession(): Promise<ServerSessionInfo> {
  return callPrivateApi<ServerSessionInfo>('auth.me');
}

export function fetchAdminAuditLogs(limitCount = 50): Promise<ServerAuditLogEntry[]> {
  return callPrivateApi<ServerAuditLogEntry[]>('admin.auditLogs', { limit: limitCount });
}

function formatThaiTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) {
    const date = ts.toDate();
    return date.toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'เมื่อสักครู่';
}

function toTimestampMs(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  return 0;
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export function isStaffOrAdminProfile(
  user: User | null,
  profile: FirestoreUserProfile | null
): boolean {
  if (!user || !user.emailVerified || !isUniversityEmail(user.email)) return false;
  if (isBootstrapAdminEmail(user.email)) return true;
  if (!profile || profile.accountStatus !== 'ACTIVE') return false;
  return (
    profile.role === 'System Admin' ||
    profile.role === 'Hub Staff' ||
    profile.role === 'Delivery Staff'
  );
}

export async function fetchUserProfile(uid: string): Promise<FirestoreUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      name: String(data.name ?? ''),
      email: String(data.email ?? ''),
      department: String(data.department ?? ''),
      role: (data.role as UserRoleName) ?? 'Sender',
      accountStatus: (data.accountStatus as 'ACTIVE' | 'PENDING') ?? 'PENDING',
      pdpaAccepted: Boolean(data.pdpaAccepted),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerUserProfile(
  user: User,
  name: string,
  department: string
): Promise<FirestoreUserProfile> {
  if (!user.emailVerified || !isUniversityEmail(user.email)) throw new Error('อนุญาตเฉพาะบัญชี @bu.ac.th ที่ยืนยันอีเมลแล้ว');
  const result = await callPrivateApi<{ accountStatus: 'ACTIVE' | 'PENDING'; profile: { name: string; department: string; role: UserRoleName } }>(
    'registration.submit', { name, department, pdpaAccepted: true }
  );
  return {
    uid: user.uid, email: user.email || '', name: result.profile.name,
    department: result.profile.department, role: result.profile.role,
    accountStatus: result.accountStatus, pdpaAccepted: true
  };
}

export async function fetchAllUsersForAdmin(): Promise<FirestoreUserProfile[]> {
  return callPrivateApi<FirestoreUserProfile[]>('admin.users.list');
}

export async function updateUserRoleOrStatus(
  targetUid: string,
  nextRole: UserRoleName,
  nextStatus: 'ACTIVE' | 'PENDING'
): Promise<void> {
  await callPrivateApi('admin.users.update', { uid: targetUid, role: nextRole, accountStatus: nextStatus });
}

export async function fetchDepartmentsFromFirestore(): Promise<DemoDepartment[]> {
  const path = 'departments';
  try {
    const q = query(collection(db, path), orderBy('code'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        code: String(data.code ?? ''),
        name: String(data.name ?? ''),
        building: String(data.building ?? ''),
        active: Boolean(data.active),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedStarterDepartments(): Promise<number> {
  const existing = await fetchDepartmentsFromFirestore();
  const existingIds = new Set(existing.map((d) => d.id));
  const missing = DEMO_DEPARTMENTS.slice(0, 10).filter((d) => !existingIds.has(d.id));
  for (const dept of missing) {
    await callPrivateApi('admin.departments.upsert', {
      id: dept.id, code: dept.code.toUpperCase(), name: dept.name,
      building: dept.building, active: dept.active
    });
  }
  return missing.length;
}

export function subscribeLiveDeliveries(
  user: User,
  profile: FirestoreUserProfile | null,
  onDeliveries: (items: DeliveryRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified || !isUniversityEmail(user.email)) {
    onError(new Error('อนุญาตเฉพาะบัญชีมหาวิทยาลัยกรุงเทพ (@bu.ac.th) เท่านั้น'));
    return () => {};
  }
  const path = 'deliveries';
  const canReadAll = isStaffOrAdminProfile(user, profile);

  const q = canReadAll
    ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50))
    : query(collection(db, path), or(where('senderUid', '==', user.uid), where('recipientEmail', '==', user.email || '')), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DeliveryRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          trackingNo: String(data.trackingNo ?? ''),
          itemType: (data.itemType as DeliveryItemType) ?? DeliveryItemType.DOCUMENT,
          description: String(data.description ?? ''),
          urgent: Boolean(data.urgent),
          senderUid: String(data.senderUid ?? ''),
          senderName: String(data.senderName ?? ''),
          originDepartment: String(data.originDepartment ?? ''),
          recipientName: String(data.recipientName ?? ''),
          recipientEmail: data.recipientEmail ? String(data.recipientEmail) : undefined,
          destinationDepartment: String(data.destinationDepartment ?? ''),
          assignedCourier: data.assignedCourier ? String(data.assignedCourier) : undefined,
          assignedCourierUid: data.assignedCourierUid ? String(data.assignedCourierUid) : undefined,
          status: (data.status as DeliveryState) ?? DeliveryState.PENDING_DROP_OFF,
          note: data.note ? String(data.note) : undefined,
          createdAt: formatThaiTimestamp(data.createdAt),
          updatedAt: formatThaiTimestamp(data.updatedAt),
          updatedAtMs: toTimestampMs(data.updatedAt),
          events: [],
        };
      });
      items.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onDeliveries(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchDeliveryEvents(deliveryId: string): Promise<DeliveryEvent[]> {
  const path = `deliveries/${deliveryId}/events`;
  try {
    const q = query(
      collection(db, 'deliveries', deliveryId, 'events'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        state: (data.state as DeliveryState) ?? DeliveryState.PENDING_DROP_OFF,
        title: String(data.title ?? ''),
        actorUid: data.actorUid ? String(data.actorUid) : undefined,
        actorName: String(data.actorName ?? ''),
        actorRole: String(data.actorRole ?? ''),
        location: String(data.location ?? ''),
        remark: data.remark ? String(data.remark) : undefined,
        timestamp: formatThaiTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFirestoreDelivery(
  user: User,
  profile: FirestoreUserProfile | null,
  input: CreateDeliveryFormInput
): Promise<string> {
  if (!user.emailVerified || !isUniversityEmail(user.email)) throw new Error('อนุญาตเฉพาะบัญชี @bu.ac.th');
  if (!profile || profile.accountStatus !== 'ACTIVE') throw new Error('บัญชียังรอผู้ดูแลระบบอนุมัติ');
  const result = await callPrivateApi<{ trackingNo: string }>('deliveries.create', input as unknown as Record<string, unknown>);
  return result.trackingNo;
}

export async function updateFirestoreDeliveryStatus(
  delivery: DeliveryRecord,
  user: User,
  profile: FirestoreUserProfile | null,
  nextState: DeliveryState,
  remark: string
): Promise<void> {
  if (!user.emailVerified || !isUniversityEmail(user.email)) throw new Error('อนุญาตเฉพาะบัญชี @bu.ac.th');
  if (!profile || profile.accountStatus !== 'ACTIVE') throw new Error('บัญชียังไม่ได้รับอนุมัติ');
  const isOwner = delivery.senderUid === user.uid;
  const allowed = getAllowedNextStatesForRole(delivery.status, profile.role, isOwner);
  if (!allowed.includes(nextState)) throw new Error('ไม่อนุญาตให้เปลี่ยนสถานะตามบทบาทหรือขั้นตอนปัจจุบัน');
  await callPrivateApi('deliveries.transition', {
    deliveryId: delivery.id, nextState, remark: clampText(remark, BLUEPRINT_BOUNDS.NOTE_MAX)
  });
}

/**
 * Guarded one-time starter seeding (Admin-triggered only, <= 10 docs).
 */
export async function seedSampleDeliveriesForTesting(
  user: User,
  profile: FirestoreUserProfile | null
): Promise<number> {
  if (!user.emailVerified || !isUniversityEmail(user.email) || !profile || profile.accountStatus !== 'ACTIVE') {
    throw new Error('บัญชีไม่มีสิทธิ์สร้างข้อมูลทดสอบ');
  }
  const result = await callPrivateApi<{ created: number }>('admin.seedSamples');
  return result.created;
}
