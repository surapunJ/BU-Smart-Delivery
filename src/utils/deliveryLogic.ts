import {
  CreateDeliveryFormInput,
  DeliveryItemType,
  DeliveryRecord,
  DeliveryState,
  HubQueueTab,
} from '../types/delivery';

export interface StatusMetadata {
  state: DeliveryState;
  label: string;
  shortLabel: string;
  tone: 'neutral' | 'blue' | 'amber' | 'green' | 'red';
  description: string;
}

export const DELIVERY_STATUS_META: Record<DeliveryState, StatusMetadata> = {
  [DeliveryState.PENDING_DROP_OFF]: {
    state: DeliveryState.PENDING_DROP_OFF,
    label: 'รอส่งเข้า Central Hub',
    shortLabel: 'รอส่งเข้า Hub',
    tone: 'neutral',
    description: 'ผู้ส่งสร้างรายการแล้ว รอนำส่งมอบที่จุดรับ-ส่งส่วนกลาง',
  },
  [DeliveryState.RECEIVED_AT_HUB]: {
    state: DeliveryState.RECEIVED_AT_HUB,
    label: 'Hub รับรายการแล้ว',
    shortLabel: 'รับเข้า Hub แล้ว',
    tone: 'blue',
    description: 'เจ้าหน้าที่ส่วนกลางรับเข้าระบบเรียบร้อยแล้ว',
  },
  [DeliveryState.SORTING]: {
    state: DeliveryState.SORTING,
    label: 'กำลังคัดแยก',
    shortLabel: 'กำลังคัดแยก',
    tone: 'amber',
    description: 'อยู่ระหว่างจัดกลุ่มตามอาคารและหน่วยงานปลายทาง',
  },
  [DeliveryState.READY_FOR_DELIVERY]: {
    state: DeliveryState.READY_FOR_DELIVERY,
    label: 'พร้อมนำส่ง',
    shortLabel: 'พร้อมนำส่ง',
    tone: 'blue',
    description: 'คัดแยกเสร็จสิ้น รอบรรจุลงรอบนำส่งของเจ้าหน้าที่',
  },
  [DeliveryState.OUT_FOR_DELIVERY]: {
    state: DeliveryState.OUT_FOR_DELIVERY,
    label: 'อยู่ระหว่างนำส่ง',
    shortLabel: 'กำลังนำส่ง',
    tone: 'amber',
    description: 'เจ้าหน้าที่กำลังเดินทางนำส่งไปยังหน่วยงานปลายทาง',
  },
  [DeliveryState.DELIVERED]: {
    state: DeliveryState.DELIVERED,
    label: 'ส่งมอบสำเร็จ',
    shortLabel: 'ส่งมอบสำเร็จ',
    tone: 'green',
    description: 'ผู้รับปลายทางตรวจสอบและยืนยันการรับมอบแล้ว',
  },
  [DeliveryState.DELIVERY_FAILED]: {
    state: DeliveryState.DELIVERY_FAILED,
    label: 'ส่งมอบไม่สำเร็จ',
    shortLabel: 'ส่งไม่สำเร็จ',
    tone: 'red',
    description: 'ไม่สามารถส่งมอบได้ตามรอบ กรุณาตรวจสอบหมายเหตุหรือจัดส่งใหม่',
  },
  [DeliveryState.RETURNED]: {
    state: DeliveryState.RETURNED,
    label: 'ส่งคืนต้นทาง',
    shortLabel: 'ส่งคืนต้นทาง',
    tone: 'red',
    description: 'รายการถูกส่งกลับคืนไปยังหน่วยงานต้นทางแล้ว',
  },
  [DeliveryState.CANCELLED]: {
    state: DeliveryState.CANCELLED,
    label: 'ยกเลิกรายการ',
    shortLabel: 'ยกเลิกแล้ว',
    tone: 'red',
    description: 'รายการถูกยกเลิกก่อนการส่งมอบเสร็จสมบูรณ์',
  },
};

export const ITEM_TYPE_LABEL: Record<DeliveryItemType, string> = {
  [DeliveryItemType.DOCUMENT]: 'เอกสาร',
  [DeliveryItemType.PARCEL]: 'พัสดุ',
  [DeliveryItemType.EQUIPMENT]: 'อุปกรณ์สำนักงาน',
};

export interface DeliveryFilterCriteria {
  searchQuery: string;
  statusFilter: DeliveryState | 'ALL';
  typeFilter: DeliveryItemType | 'ALL';
}

export function filterDeliveries(
  deliveries: DeliveryRecord[],
  criteria: DeliveryFilterCriteria
): DeliveryRecord[] {
  const query = criteria.searchQuery.trim().toLowerCase();

  return deliveries.filter((item) => {
    if (criteria.statusFilter !== 'ALL' && item.status !== criteria.statusFilter) {
      return false;
    }
    if (criteria.typeFilter !== 'ALL' && item.itemType !== criteria.typeFilter) {
      return false;
    }
    if (!query) {
      return true;
    }

    const haystack = [
      item.trackingNo,
      item.description,
      item.senderName,
      item.originDepartment,
      item.recipientName,
      item.destinationDepartment,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export interface DashboardSummary {
  totalDemoItems: number;
  inHubCount: number;
  outForDeliveryCount: number;
  deliveredCount: number;
  issueCount: number;
}

export function computeDashboardSummary(deliveries: DeliveryRecord[]): DashboardSummary {
  let inHubCount = 0;
  let outForDeliveryCount = 0;
  let deliveredCount = 0;
  let issueCount = 0;

  for (const item of deliveries) {
    switch (item.status) {
      case DeliveryState.PENDING_DROP_OFF:
      case DeliveryState.RECEIVED_AT_HUB:
      case DeliveryState.SORTING:
      case DeliveryState.READY_FOR_DELIVERY:
        inHubCount += 1;
        break;
      case DeliveryState.OUT_FOR_DELIVERY:
        outForDeliveryCount += 1;
        break;
      case DeliveryState.DELIVERED:
        deliveredCount += 1;
        break;
      case DeliveryState.DELIVERY_FAILED:
      case DeliveryState.RETURNED:
      case DeliveryState.CANCELLED:
        issueCount += 1;
        break;
    }
  }

  return {
    totalDemoItems: deliveries.length,
    inHubCount,
    outForDeliveryCount,
    deliveredCount,
    issueCount,
  };
}

export function groupDeliveriesForHub(
  deliveries: DeliveryRecord[]
): Record<HubQueueTab, DeliveryRecord[]> {
  return {
    incoming: deliveries.filter(
      (d) =>
        d.status === DeliveryState.PENDING_DROP_OFF ||
        d.status === DeliveryState.RECEIVED_AT_HUB
    ),
    sorting: deliveries.filter((d) => d.status === DeliveryState.SORTING),
    ready: deliveries.filter((d) => d.status === DeliveryState.READY_FOR_DELIVERY),
    dispatched: deliveries.filter(
      (d) =>
        d.status === DeliveryState.OUT_FOR_DELIVERY ||
        d.status === DeliveryState.DELIVERED ||
        d.status === DeliveryState.DELIVERY_FAILED
    ),
  };
}

export function getSuggestedNextStates(current: DeliveryState): DeliveryState[] {
  switch (current) {
    case DeliveryState.PENDING_DROP_OFF:
      return [DeliveryState.RECEIVED_AT_HUB, DeliveryState.CANCELLED];
    case DeliveryState.RECEIVED_AT_HUB:
      return [DeliveryState.SORTING, DeliveryState.READY_FOR_DELIVERY];
    case DeliveryState.SORTING:
      return [DeliveryState.READY_FOR_DELIVERY];
    case DeliveryState.READY_FOR_DELIVERY:
      return [DeliveryState.OUT_FOR_DELIVERY];
    case DeliveryState.OUT_FOR_DELIVERY:
      return [DeliveryState.DELIVERED, DeliveryState.DELIVERY_FAILED];
    case DeliveryState.DELIVERY_FAILED:
      return [DeliveryState.READY_FOR_DELIVERY, DeliveryState.RETURNED];
    default:
      return [];
  }
}

export interface ValidationErrors {
  description?: string;
  senderName?: string;
  originDepartment?: string;
  recipientName?: string;
  destinationDepartment?: string;
  recipientEmail?: string;
}

export function validateCreateDeliveryForm(input: CreateDeliveryFormInput): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!input.description.trim() || input.description.trim().length < 4) {
    errors.description = 'กรุณาระบุรายละเอียดสิ่งของอย่างน้อย 4 ตัวอักษร';
  }
  if (!input.senderName.trim()) {
    errors.senderName = 'กรุณาระบุชื่อผู้ส่ง (ตัวอย่าง)';
  }
  if (!input.originDepartment.trim()) {
    errors.originDepartment = 'กรุณาเลือกหน่วยงานต้นทาง';
  }
  if (!input.recipientName.trim()) {
    errors.recipientName = 'กรุณาระบุชื่อผู้รับปลายทาง (ตัวอย่าง)';
  }
  const recipientEmail = (input.recipientEmail || '').trim();
  if (!recipientEmail) {
    errors.recipientEmail = 'กรุณาระบุอีเมลมหาวิทยาลัยของผู้รับเพื่อยืนยันการรับมอบ';
  } else if (!/^[^@\s]+@bu\.ac\.th$/i.test(recipientEmail)) {
    errors.recipientEmail = 'อีเมลผู้รับต้องเป็นบัญชี @bu.ac.th';
  }
  if (!input.destinationDepartment.trim()) {
    errors.destinationDepartment = 'กรุณาเลือกหน่วยงานปลายทาง';
  } else if (
    input.originDepartment.trim() &&
    input.destinationDepartment.trim() === input.originDepartment.trim()
  ) {
    errors.destinationDepartment = 'หน่วยงานปลายทางต้องแตกต่างจากหน่วยงานต้นทาง';
  }

  return errors;
}

export function createDemoTrackingNo(existingCount: number): string {
  const suffix = String(9000 + existingCount * 17 + 13).slice(-4);
  return `BU-DEMO-${suffix}`;
}


/** Server-mirrored role transition policy. DELIVERED is reserved for verified proof of delivery. */
export function getAllowedNextStatesForRole(
  current: DeliveryState,
  role: import('../types/delivery').UserRoleName | null | undefined,
  isOwner: boolean
): DeliveryState[] {
  if ([DeliveryState.DELIVERED, DeliveryState.RETURNED, DeliveryState.CANCELLED].includes(current)) return [];
  if (isOwner && current === DeliveryState.PENDING_DROP_OFF) return [DeliveryState.CANCELLED];
  switch (role) {
    case 'Hub Staff':
      if (current === DeliveryState.PENDING_DROP_OFF) return [DeliveryState.RECEIVED_AT_HUB];
      if (current === DeliveryState.RECEIVED_AT_HUB) return [DeliveryState.SORTING];
      if (current === DeliveryState.SORTING) return [DeliveryState.READY_FOR_DELIVERY];
      if (current === DeliveryState.DELIVERY_FAILED) return [DeliveryState.READY_FOR_DELIVERY, DeliveryState.RETURNED];
      return [];
    case 'Delivery Staff':
      if (current === DeliveryState.READY_FOR_DELIVERY) return [DeliveryState.OUT_FOR_DELIVERY];
      if (current === DeliveryState.OUT_FOR_DELIVERY) return [DeliveryState.DELIVERY_FAILED];
      return [];
    case 'System Admin':
      if (current === DeliveryState.PENDING_DROP_OFF) return [DeliveryState.RECEIVED_AT_HUB];
      if (current === DeliveryState.RECEIVED_AT_HUB) return [DeliveryState.SORTING];
      if (current === DeliveryState.SORTING) return [DeliveryState.READY_FOR_DELIVERY];
      if (current === DeliveryState.READY_FOR_DELIVERY) return [DeliveryState.OUT_FOR_DELIVERY];
      if (current === DeliveryState.OUT_FOR_DELIVERY) return [DeliveryState.DELIVERY_FAILED];
      if (current === DeliveryState.DELIVERY_FAILED) return [DeliveryState.READY_FOR_DELIVERY, DeliveryState.RETURNED];
      return [];
    default:
      return [];
  }
}
