export type AppPage = 'dashboard' | 'deliveries' | 'tracking' | 'hub' | 'reports' | 'admin';

export enum DeliveryState {
  PENDING_DROP_OFF = 'PENDING_DROP_OFF',
  RECEIVED_AT_HUB = 'RECEIVED_AT_HUB',
  SORTING = 'SORTING',
  READY_FOR_DELIVERY = 'READY_FOR_DELIVERY',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  DELIVERY_FAILED = 'DELIVERY_FAILED',
  RETURNED = 'RETURNED',
  CANCELLED = 'CANCELLED',
}

export enum DeliveryItemType {
  DOCUMENT = 'DOCUMENT',
  PARCEL = 'PARCEL',
  EQUIPMENT = 'EQUIPMENT',
}

export type HubQueueTab = 'incoming' | 'sorting' | 'ready' | 'dispatched';

export type UserRoleName =
  | 'Sender'
  | 'Hub Staff'
  | 'Delivery Staff'
  | 'Recipient'
  | 'System Admin';

export interface DeliveryEvent {
  id: string;
  state: DeliveryState;
  title: string;
  actorUid?: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  location: string;
  remark?: string;
}

export interface DeliveryRecord {
  id: string;
  trackingNo: string;
  itemType: DeliveryItemType;
  description: string;
  urgent?: boolean;
  senderUid?: string;
  senderName: string;
  originDepartment: string;
  recipientName: string;
  recipientEmail?: string;
  destinationDepartment: string;
  assignedCourier?: string;
  assignedCourierUid?: string;
  status: DeliveryState;
  note?: string;
  createdAt: string;
  updatedAt: string;
  updatedAtMs?: number;
  hasAttachmentDemo?: boolean;
  events: DeliveryEvent[];
}

export interface DemoDepartment {
  id: string;
  code: string;
  name: string;
  building: string;
  active: boolean;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  department: string;
  roles: string[];
  accountStatus: 'ACTIVE' | 'PENDING';
}

export interface FirestoreUserProfile {
  uid: string;
  name: string;
  email: string;
  department: string;
  role: UserRoleName;
  accountStatus: 'ACTIVE' | 'PENDING';
  pdpaAccepted: boolean;
}

export interface RoleDefinition {
  id: string;
  name: UserRoleName;
  thaiName: string;
  responsibility: string;
  samplePermissions: string[];
}

export interface CreateDeliveryFormInput {
  itemType: DeliveryItemType;
  description: string;
  senderName: string;
  originDepartment: string;
  recipientName: string;
  recipientEmail?: string;
  destinationDepartment: string;
  urgent: boolean;
  note?: string;
}

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  message: string;
}
