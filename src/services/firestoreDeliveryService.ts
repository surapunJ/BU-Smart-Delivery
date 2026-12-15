import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isUniversityEmail,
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
import {
  createDeliveryViaApi,
  fetchAllUsersViaApi,
  fetchAuditLogsViaApi,
  registerUserViaApi,
  seedDepartmentsViaApi,
  seedSampleDeliveriesViaApi,
  ServerAuditLogEntry,
  updateDeliveryStatusViaApi,
  updateUserRoleViaApi,
} from './privateApiClient';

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
  return registerUserViaApi(user, name, department);
}

export async function fetchAllUsersForAdmin(user: User): Promise<FirestoreUserProfile[]> {
  return fetchAllUsersViaApi(user);
}

export async function updateUserRoleOrStatus(
  user: User,
  targetUid: string,
  nextRole: UserRoleName,
  nextStatus: 'ACTIVE' | 'PENDING'
): Promise<void> {
  await updateUserRoleViaApi(user, targetUid, nextRole, nextStatus);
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

export async function seedStarterDepartments(user: User): Promise<number> {
  return seedDepartmentsViaApi(user);
}

export function subscribeLiveDeliveries(
  user: User,
  profile: FirestoreUserProfile | null,
  onDeliveries: (items: DeliveryRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified || !isUniversityEmail(user.email)) {
    onError(new Error('จำกัดการเข้าถึงเฉพาะบัญชี @bu.ac.th ที่ยืนยันตัวตนแล้วเท่านั้น'));
    return () => {};
  }

  const path = 'deliveries';
  const canReadAll = isStaffOrAdminProfile(user, profile);

  const q = canReadAll
    ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50))
    : query(collection(db, path), where('senderUid', '==', user.uid), limit(50));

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
        onError(wrapped instanceof Error ? wrapped : new Error('ไม่สามารถโหลดข้อมูลจัดส่งได้'));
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
  _profile: FirestoreUserProfile | null,
  input: CreateDeliveryFormInput
): Promise<string> {
  const created = await createDeliveryViaApi(user, input);
  return created.trackingNo;
}

export async function updateFirestoreDeliveryStatus(
  delivery: DeliveryRecord,
  user: User,
  _profile: FirestoreUserProfile | null,
  nextState: DeliveryState,
  remark: string
): Promise<void> {
  await updateDeliveryStatusViaApi(user, delivery.id, nextState, remark);
}

export async function seedSampleDeliveriesForTesting(
  user: User,
  _profile: FirestoreUserProfile | null
): Promise<number> {
  return seedSampleDeliveriesViaApi(user);
}

export async function fetchAdminAuditLogs(user: User): Promise<ServerAuditLogEntry[]> {
  return fetchAuditLogsViaApi(user, 50);
}
