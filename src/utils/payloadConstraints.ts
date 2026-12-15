import {
  CreateDeliveryFormInput,
  DeliveryItemType,
  DeliveryState,
  UserRoleName,
} from '../types/delivery';

/**
 * Verbatim schema bounds synchronized with firebase-blueprint.json & firestore.rules
 */
export const BLUEPRINT_BOUNDS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  TRACKING_NO_PATTERN: /^[A-Z0-9-]+$/,
  TRACKING_NO_MIN: 6,
  TRACKING_NO_MAX: 32,
  DESCRIPTION_MIN: 4,
  DESCRIPTION_MAX: 300,
  NAME_MIN: 1,
  NAME_MAX: 100,
  EMAIL_MIN: 5,
  EMAIL_MAX: 150,
  DEPT_MIN: 1,
  DEPT_MAX: 120,
  NOTE_MAX: 300,
  TITLE_MAX: 120,
  ROLE_LABEL_MAX: 60,
  LOCATION_MAX: 120,
  COURIER_MAX: 100,
  DEPT_CODE_PATTERN: /^[A-Z0-9_-]+$/,
  DEPT_CODE_MAX: 32,
} as const;

export function clampText(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= BLUEPRINT_BOUNDS.ID_MAX &&
    BLUEPRINT_BOUNDS.ID_PATTERN.test(id)
  );
}

export function generateLiveTrackingNo(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const randomAlpha = Math.random().toString(36).slice(2, 5).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  return `BU-${randomAlpha}-${randomDigits}`;
}

export interface SanitizedDeliveryWrite {
  trackingNo: string;
  itemType: DeliveryItemType;
  description: string;
  urgent: boolean;
  senderUid: string;
  senderName: string;
  originDepartment: string;
  recipientName: string;
  recipientEmail?: string;
  destinationDepartment: string;
  status: DeliveryState.PENDING_DROP_OFF;
  note?: string;
}

export function buildCreateDeliveryPayload(
  senderUid: string,
  input: CreateDeliveryFormInput,
  trackingNo: string
): SanitizedDeliveryWrite {
  const cleanTrackingNo = clampText(trackingNo.toUpperCase(), BLUEPRINT_BOUNDS.TRACKING_NO_MAX);
  if (
    !isValidFirestoreId(senderUid) ||
    cleanTrackingNo.length < BLUEPRINT_BOUNDS.TRACKING_NO_MIN ||
    !BLUEPRINT_BOUNDS.TRACKING_NO_PATTERN.test(cleanTrackingNo)
  ) {
    throw new Error('ข้อมูลรหัสผู้ส่งหรือเลข Tracking ไม่ถูกต้องตามรูปแบบที่กำหนด');
  }

  const description = clampText(input.description, BLUEPRINT_BOUNDS.DESCRIPTION_MAX);
  if (description.length < BLUEPRINT_BOUNDS.DESCRIPTION_MIN) {
    throw new Error('รายละเอียดสิ่งของต้องมีความยาวอย่างน้อย 4 ตัวอักษร');
  }

  const senderName = clampText(input.senderName, BLUEPRINT_BOUNDS.NAME_MAX);
  const originDepartment = clampText(input.originDepartment, BLUEPRINT_BOUNDS.DEPT_MAX);
  const recipientName = clampText(input.recipientName, BLUEPRINT_BOUNDS.NAME_MAX);
  const destinationDepartment = clampText(input.destinationDepartment, BLUEPRINT_BOUNDS.DEPT_MAX);

  if (!senderName || !originDepartment || !recipientName || !destinationDepartment) {
    throw new Error('กรุณากรอกข้อมูลผู้ส่ง ผู้รับ และหน่วยงานให้ครบถ้วน');
  }

  const payload: SanitizedDeliveryWrite = {
    trackingNo: cleanTrackingNo,
    itemType: input.itemType,
    description,
    urgent: Boolean(input.urgent),
    senderUid,
    senderName,
    originDepartment,
    recipientName,
    destinationDepartment,
    status: DeliveryState.PENDING_DROP_OFF,
  };

  const cleanRecipientEmail = clampText(input.recipientEmail, BLUEPRINT_BOUNDS.EMAIL_MAX);
  if (cleanRecipientEmail) {
    payload.recipientEmail = cleanRecipientEmail;
  }

  const cleanNote = clampText(input.note, BLUEPRINT_BOUNDS.NOTE_MAX);
  if (cleanNote) {
    payload.note = cleanNote;
  }

  return payload;
}

export interface SanitizedUserCreatePayload {
  uid: string;
  name: string;
  email: string;
  department: string;
  role: UserRoleName;
  accountStatus: 'PENDING' | 'ACTIVE';
  pdpaAccepted: true;
}

export function buildCreateUserPayload(
  uid: string,
  email: string,
  name: string,
  department: string,
  isBootstrapAdmin: boolean
): SanitizedUserCreatePayload {
  const cleanName = clampText(name, BLUEPRINT_BOUNDS.NAME_MAX);
  const cleanEmail = clampText(email, BLUEPRINT_BOUNDS.EMAIL_MAX);
  const cleanDept = clampText(department, BLUEPRINT_BOUNDS.DEPT_MAX);

  if (!isValidFirestoreId(uid)) {
    throw new Error('UID ผู้ใช้ไม่ถูกต้อง');
  }
  if (!cleanName || cleanEmail.length < BLUEPRINT_BOUNDS.EMAIL_MIN || !cleanDept) {
    throw new Error('กรุณากรอกชื่อ อีเมล และหน่วยงานให้ครบถ้วน');
  }

  return {
    uid,
    name: cleanName,
    email: cleanEmail,
    department: cleanDept,
    role: isBootstrapAdmin ? 'System Admin' : 'Sender',
    accountStatus: isBootstrapAdmin ? 'ACTIVE' : 'PENDING',
    pdpaAccepted: true,
  };
}
