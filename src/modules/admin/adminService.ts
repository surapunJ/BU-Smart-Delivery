import { callPrivateApi } from '../../services/appScriptApi';
import type { UserRoleName } from '../../types/delivery';

export interface AdminUserRow {
  uid: string;
  email: string;
  name: string;
  department: string;
  role: UserRoleName;
  accountStatus: 'ACTIVE' | 'PENDING';
}

export const listAdminUsers = () => callPrivateApi<AdminUserRow[]>('admin.users.list');
export const updateAdminUser = (uid: string, role: UserRoleName, accountStatus: 'ACTIVE' | 'PENDING') =>
  callPrivateApi<{ uid: string; updated: true }>('admin.users.update', { uid, role, accountStatus });
export const listDepartments = () => callPrivateApi<Array<{ id: string; code: string; name: string; building: string; active: boolean }>>('admin.departments.list');
export const saveDepartment = (department: { id: string; code: string; name: string; building: string; active: boolean }) =>
  callPrivateApi<{ id: string; saved: true }>('admin.departments.upsert', department);

export const linkLineUser = (uid: string, lineUserId: string) =>
  callPrivateApi<{ uid: string; linked: true }>('admin.users.linkLine', { uid, lineUserId });
