import { User } from 'firebase/auth';
import {
  CreateDeliveryFormInput,
  DeliveryState,
  FirestoreUserProfile,
  UserRoleName,
} from '../types/delivery';

export interface ServerSessionInfo {
  uid: string;
  name: string;
  department: string;
  role: UserRoleName;
  accountStatus: 'ACTIVE' | 'PENDING';
  registered: boolean;
  isAdmin: boolean;
  isStaffOrAdmin: boolean;
  allowedDomain: string;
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

async function callPrivateApi<T>(
  user: User,
  endpoint: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}
): Promise<T> {
  const token = await user.getIdToken();
  const res = await fetch(endpoint, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  } & T;

  if (!res.ok) {
    throw new Error(payload.message || payload.error || `API request failed (${res.status})`);
  }

  return payload;
}

export function verifyServerSession(user: User): Promise<ServerSessionInfo> {
  return callPrivateApi<ServerSessionInfo>(user, '/api/session');
}

export function registerUserViaApi(
  user: User,
  name: string,
  department: string
): Promise<FirestoreUserProfile> {
  return callPrivateApi<FirestoreUserProfile>(user, '/api/users/register', {
    method: 'POST',
    body: {
      name,
      department,
      pdpaAccepted: true,
    },
  });
}

export function createDeliveryViaApi(
  user: User,
  input: CreateDeliveryFormInput
): Promise<{ deliveryId: string; trackingNo: string }> {
  return callPrivateApi<{ deliveryId: string; trackingNo: string }>(user, '/api/deliveries', {
    method: 'POST',
    body: {
      itemType: input.itemType,
      description: input.description,
      senderName: input.senderName,
      originDepartment: input.originDepartment,
      recipientName: input.recipientName,
      recipientEmail: input.recipientEmail,
      destinationDepartment: input.destinationDepartment,
      urgent: input.urgent,
      note: input.note,
    },
  });
}

export function updateDeliveryStatusViaApi(
  user: User,
  deliveryId: string,
  nextState: DeliveryState,
  remark: string
): Promise<{ ok: boolean; status: DeliveryState }> {
  return callPrivateApi<{ ok: boolean; status: DeliveryState }>(
    user,
    `/api/deliveries/${encodeURIComponent(deliveryId)}/status`,
    {
      method: 'PATCH',
      body: {
        nextState,
        remark,
      },
    }
  );
}

export async function fetchAllUsersViaApi(user: User): Promise<FirestoreUserProfile[]> {
  const res = await callPrivateApi<{ users: FirestoreUserProfile[] }>(user, '/api/admin/users');
  return res.users;
}

export function updateUserRoleViaApi(
  user: User,
  targetUid: string,
  role: UserRoleName,
  accountStatus: 'ACTIVE' | 'PENDING'
): Promise<{ ok: boolean }> {
  return callPrivateApi<{ ok: boolean }>(
    user,
    `/api/admin/users/${encodeURIComponent(targetUid)}`,
    {
      method: 'PATCH',
      body: {
        role,
        accountStatus,
      },
    }
  );
}

export async function seedDepartmentsViaApi(user: User): Promise<number> {
  const res = await callPrivateApi<{ added: number }>(user, '/api/admin/departments/seed', {
    method: 'POST',
  });
  return res.added;
}

export async function seedSampleDeliveriesViaApi(user: User): Promise<number> {
  const res = await callPrivateApi<{ added: number }>(user, '/api/admin/deliveries/seed', {
    method: 'POST',
  });
  return res.added;
}

export async function fetchAuditLogsViaApi(
  user: User,
  limit = 50
): Promise<ServerAuditLogEntry[]> {
  const res = await callPrivateApi<{ logs: ServerAuditLogEntry[] }>(
    user,
    `/api/admin/audit-logs?limit=${limit}`
  );
  return res.logs;
}
