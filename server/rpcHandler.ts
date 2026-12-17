import crypto from 'node:crypto';
import type {
  AuthoritativeRole,
  AuthoritativeUserContext,
  AuditLogger,
  FirestoreRestClient,
  AccountStatus,
} from './security.ts';
import {
  isValidResourceId,
  sanitizeErrorForClient,
  sanitizeText,
  toFirestoreFields,
} from './security.ts';
import type { PrivateDataStore } from './privateStore.ts';

const VALID_ROLES: AuthoritativeRole[] = [
  'Sender',
  'Hub Staff',
  'Delivery Staff',
  'Recipient',
  'System Admin',
];
const VALID_ACCOUNT_STATUSES: AccountStatus[] = ['ACTIVE', 'PENDING'];
const VALID_ITEM_TYPES = ['DOCUMENT', 'PARCEL', 'EQUIPMENT'] as const;
const VALID_DELIVERY_STATES = [
  'PENDING_DROP_OFF',
  'RECEIVED_AT_HUB',
  'SORTING',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNED',
  'CANCELLED',
] as const;
const TERMINAL_STATES = new Set(['DELIVERED', 'RETURNED', 'CANCELLED']);

const STATUS_LABELS_TH: Record<string, string> = {
  PENDING_DROP_OFF: 'รอส่งเข้า Central Hub',
  RECEIVED_AT_HUB: 'Hub รับรายการแล้ว',
  SORTING: 'กำลังคัดแยก',
  READY_FOR_DELIVERY: 'พร้อมนำส่ง',
  OUT_FOR_DELIVERY: 'อยู่ระหว่างนำส่ง',
  DELIVERED: 'ส่งมอบสำเร็จ',
  DELIVERY_FAILED: 'ส่งมอบไม่สำเร็จ',
  RETURNED: 'ส่งคืนต้นทาง',
  CANCELLED: 'ยกเลิกรายการ',
};

class RpcApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function generateTrackingNo(): string {
  const randomDigits = crypto.randomInt(1000, 9999);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let alpha = '';
  for (let i = 0; i < 3; i += 1) {
    alpha += chars[crypto.randomInt(0, chars.length)];
  }
  return `BU-${alpha}-${randomDigits}`;
}

function generateAutoId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function requireActiveUser(ctx: AuthoritativeUserContext): void {
  if (!ctx.isAdmin && (!ctx.registered || ctx.accountStatus !== 'ACTIVE')) {
    throw new RpcApiError(
      403,
      'ACCOUNT_PENDING',
      'บัญชีอยู่ระหว่างรอผู้ดูแลระบบอนุมัติเป็น ACTIVE'
    );
  }
}

function requireAdminUser(ctx: AuthoritativeUserContext): void {
  if (!ctx.isAdmin) {
    throw new RpcApiError(
      403,
      'FORBIDDEN',
      'เฉพาะผู้ดูแลระบบ (System Admin) เท่านั้นที่สามารถใช้งานส่วนนี้ได้'
    );
  }
}

function canReadDelivery(
  ctx: AuthoritativeUserContext,
  delivery: Record<string, string | boolean | number>
): boolean {
  if (ctx.isStaffOrAdmin) return true;
  if (String(delivery.senderUid ?? '') === ctx.uid) return true;
  const recipientEmail = String(delivery.recipientEmail ?? '').trim().toLowerCase();
  return Boolean(recipientEmail && recipientEmail === ctx.email.toLowerCase());
}

export interface RpcHandlerDeps {
  firestore: FirestoreRestClient;
  auditLogger: AuditLogger;
  privateStore: PrivateDataStore;
}

export async function dispatchPrivateRpcAction(
  action: string,
  payload: Record<string, unknown>,
  ctx: AuthoritativeUserContext,
  rawIdToken: string,
  deps: RpcHandlerDeps
): Promise<unknown> {
  const { firestore, auditLogger, privateStore } = deps;

  const settings = privateStore.getSettings();
  const mutationActions = new Set([
    'registration.submit',
    'deliveries.create',
    'deliveries.transition',
    'deliveries.assign',
    'deliveries.proofOfDelivery',
    'deliveries.attachment.upload',
  ]);
  if (settings.maintenanceMode && !ctx.isAdmin && mutationActions.has(action)) {
    throw new RpcApiError(
      503,
      'MAINTENANCE_MODE',
      'ระบบอยู่ในโหมดปิดปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง'
    );
  }

  switch (action) {
    case 'auth.me': {
      auditLogger.record({
        action: 'SESSION_VERIFIED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: '/api/rpc:auth.me',
        outcome: 'SUCCESS',
        summary: `Verified @bu.ac.th session (registered=${ctx.registered}, status=${ctx.accountStatus})`,
      });
      return {
        uid: ctx.uid,
        email: ctx.email,
        name: ctx.name,
        department: ctx.department,
        role: ctx.role,
        accountStatus: ctx.accountStatus,
        registered: ctx.registered,
        isAdmin: ctx.isAdmin,
        isStaffOrAdmin: ctx.isStaffOrAdmin,
      };
    }

    case 'staff.lookup': {
      return {
        found: ctx.registered,
        profile: ctx.registered ? { name: ctx.name, department: ctx.department } : null,
      };
    }

    case 'registration.submit': {
      const cleanName = sanitizeText(payload.name, 100);
      const cleanDepartment = sanitizeText(payload.department, 120);
      const pdpaAccepted = payload.pdpaAccepted === true;

      if (!cleanName || !cleanDepartment || !pdpaAccepted) {
        throw new RpcApiError(
          400,
          'VALIDATION_ERROR',
          'กรุณากรอกชื่อ หน่วยงาน และยอมรับประกาศ PDPA ให้ครบถ้วน'
        );
      }

      const assignedRole: AuthoritativeRole = ctx.isAdmin ? 'System Admin' : 'Sender';
      const assignedStatus: AccountStatus = ctx.isAdmin ? 'ACTIVE' : 'PENDING';

      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`users/${ctx.uid}`),
              fields: toFirestoreFields({
                uid: ctx.uid,
                name: cleanName,
                email: ctx.email,
                department: cleanDepartment,
                role: assignedRole,
                accountStatus: assignedStatus,
                pdpaAccepted: true,
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
        ],
        rawIdToken
      );

      auditLogger.record({
        action: 'USER_REGISTERED',
        actorUid: ctx.uid,
        actorRole: assignedRole,
        targetPath: `users/${ctx.uid}`,
        outcome: 'SUCCESS',
        summary: `Registered user profile with server-enforced status=${assignedStatus}`,
      });

      return {
        accountStatus: assignedStatus,
        profile: {
          name: cleanName,
          department: cleanDepartment,
          role: assignedRole,
        },
      };
    }

    case 'deliveries.create': {
      requireActiveUser(ctx);

      const itemType = String(payload.itemType ?? '');
      if (!VALID_ITEM_TYPES.includes(itemType as (typeof VALID_ITEM_TYPES)[number])) {
        throw new RpcApiError(400, 'VALIDATION_ERROR', 'ประเภทสิ่งของไม่ถูกต้อง');
      }

      const description = sanitizeText(payload.description, 300);
      const senderName = sanitizeText(payload.senderName || ctx.name, 100);
      const originDepartment = sanitizeText(payload.originDepartment, 120);
      const recipientName = sanitizeText(payload.recipientName, 100);
      const destinationDepartment = sanitizeText(payload.destinationDepartment, 120);
      const recipientEmail = sanitizeText(payload.recipientEmail, 150);
      const note = sanitizeText(payload.note, 300);
      const urgent = payload.urgent === true;

      if (description.length < 4) {
        throw new RpcApiError(
          400,
          'VALIDATION_ERROR',
          'รายละเอียดสิ่งของต้องมีความยาวอย่างน้อย 4 ตัวอักษร'
        );
      }
      if (!senderName || !originDepartment || !recipientName || !destinationDepartment) {
        throw new RpcApiError(
          400,
          'VALIDATION_ERROR',
          'กรุณากรอกข้อมูลผู้ส่ง ผู้รับ และหน่วยงานให้ครบถ้วน'
        );
      }
      if (originDepartment === destinationDepartment) {
        throw new RpcApiError(
          400,
          'VALIDATION_ERROR',
          'หน่วยงานปลายทางต้องแตกต่างจากหน่วยงานต้นทาง'
        );
      }
      if (recipientEmail && !recipientEmail.includes('@')) {
        throw new RpcApiError(400, 'VALIDATION_ERROR', 'รูปแบบอีเมลผู้รับไม่ถูกต้อง');
      }

      const deliveryId = generateAutoId();
      const eventId = generateAutoId();
      const trackingNo = generateTrackingNo();

      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}`),
              fields: toFirestoreFields({
                trackingNo,
                itemType,
                description,
                urgent,
                senderUid: ctx.uid,
                senderName,
                originDepartment,
                recipientName,
                ...(recipientEmail ? { recipientEmail } : {}),
                destinationDepartment,
                status: 'PENDING_DROP_OFF',
                ...(note ? { note } : {}),
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}/events/${eventId}`),
              fields: toFirestoreFields({
                state: 'PENDING_DROP_OFF',
                title: 'สร้างรายการจัดส่งแล้ว · รอนำส่งที่ Central Hub',
                actorUid: ctx.uid,
                actorName: sanitizeText(ctx.name || senderName, 100),
                actorRole: sanitizeText(ctx.role, 60),
                location: originDepartment,
                ...(note ? { remark: note } : {}),
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ],
        rawIdToken
      );

      auditLogger.record({
        action: 'DELIVERY_CREATED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Created delivery ${trackingNo}`,
      });

      return { deliveryId, trackingNo };
    }

    case 'deliveries.transition': {
      requireActiveUser(ctx);

      const deliveryId = String(payload.deliveryId ?? '');
      if (!isValidResourceId(deliveryId)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการจัดส่งไม่ถูกต้อง');
      }

      const nextState = String(payload.nextState ?? '');
      const remark = sanitizeText(payload.remark, 300);
      if (!VALID_DELIVERY_STATES.includes(nextState as (typeof VALID_DELIVERY_STATES)[number])) {
        throw new RpcApiError(400, 'VALIDATION_ERROR', 'สถานะจัดส่งที่เลือกไม่ถูกต้อง');
      }

      const rawDocRes = await fetch(
        `https://firestore.googleapis.com/v1/${firestore.documentName(`deliveries/${deliveryId}`)}`,
        { method: 'GET', headers: { Authorization: `Bearer ${rawIdToken}` } }
      );
      if (rawDocRes.status === 404) {
        throw new RpcApiError(404, 'NOT_FOUND', 'ไม่พบรายการจัดส่งที่ต้องการอัปเดต');
      }
      if (!rawDocRes.ok) {
        throw new Error(`Firestore GET error (${rawDocRes.status})`);
      }

      const rawDocJson = (await rawDocRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      const existingFields = rawDocJson.fields ?? {};
      const currentStatus = String(existingFields.status?.stringValue ?? '');
      const ownerUid = String(existingFields.senderUid?.stringValue ?? '');
      const trackingNo = String(existingFields.trackingNo?.stringValue ?? deliveryId);
      const destinationDepartment = String(
        existingFields.destinationDepartment?.stringValue ?? 'ปลายทาง'
      );

      const isSenderCancel =
        ownerUid === ctx.uid &&
        currentStatus === 'PENDING_DROP_OFF' &&
        nextState === 'CANCELLED';

      const allowedByRbac =
        ctx.isAdmin ||
        (ctx.isStaffOrAdmin && !TERMINAL_STATES.has(currentStatus)) ||
        isSenderCancel;

      if (!allowedByRbac) {
        auditLogger.record({
          action: 'AUTHZ_DENIED',
          actorUid: ctx.uid,
          actorRole: ctx.role,
          targetPath: `deliveries/${deliveryId}`,
          outcome: 'DENIED',
          summary: `Denied status transition ${currentStatus} -> ${nextState}`,
        });
        throw new RpcApiError(
          403,
          'FORBIDDEN',
          'คุณไม่มีสิทธิ์เปลี่ยนสถานะรายการนี้ในขั้นตอนปัจจุบัน'
        );
      }

      const patchFields: Record<string, string | boolean | number | undefined> = {
        status: nextState,
        ...(nextState === 'OUT_FOR_DELIVERY'
          ? { assignedCourier: sanitizeText(ctx.name, 100) }
          : {}),
      };

      const mergedFields: Record<string, unknown> = {
        ...existingFields,
        ...toFirestoreFields(patchFields),
      };

      const eventId = generateAutoId();
      const location =
        nextState === 'DELIVERED'
          ? destinationDepartment
          : 'จุดรับ-ส่งส่วนกลาง (Central Hub)';

      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}`),
              fields: mergedFields,
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true },
          },
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}/events/${eventId}`),
              fields: toFirestoreFields({
                state: nextState,
                title: STATUS_LABELS_TH[nextState] || nextState,
                actorUid: ctx.uid,
                actorName: sanitizeText(ctx.name || 'เจ้าหน้าที่', 100),
                actorRole: sanitizeText(ctx.role, 60),
                location: sanitizeText(location, 120),
                ...(remark ? { remark } : {}),
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ],
        rawIdToken
      );

      auditLogger.record({
        action: 'DELIVERY_STATUS_UPDATED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Updated ${trackingNo} status ${currentStatus} -> ${nextState}`,
      });

      return { ok: true, status: nextState };
    }

    case 'hub.couriers.list': {
      requireActiveUser(ctx);
      if (!ctx.isAdmin && ctx.role !== 'Hub Staff') {
        throw new RpcApiError(
          403,
          'FORBIDDEN',
          'เฉพาะ Hub Staff หรือ System Admin เท่านั้นที่ดูรายชื่อผู้นำส่งได้'
        );
      }

      if (!ctx.isAdmin) {
        // Under untouched firestore.rules, only System Admin can list /users collection directly.
        return [];
      }

      const docs = await firestore.listCollection('users', rawIdToken, 100);
      return docs
        .filter(
          (d) =>
            String(d.data.accountStatus ?? '') === 'ACTIVE' &&
            String(d.data.role ?? '') === 'Delivery Staff'
        )
        .map((d) => ({
          uid: String(d.data.uid ?? d.id),
          name: String(d.data.name ?? ''),
          department: String(d.data.department ?? ''),
        }));
    }

    case 'deliveries.assign': {
      requireActiveUser(ctx);
      if (!ctx.isAdmin && ctx.role !== 'Hub Staff') {
        throw new RpcApiError(
          403,
          'FORBIDDEN',
          'เฉพาะ Hub Staff หรือ System Admin เท่านั้นที่มอบหมายงานนำส่งได้'
        );
      }

      const deliveryId = String(payload.deliveryId ?? '');
      const courierUid = String(payload.courierUid ?? '');
      if (!isValidResourceId(deliveryId) || !isValidResourceId(courierUid)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการหรือรหัสเจ้าหน้าที่ไม่ถูกต้อง');
      }

      const [rawDocRes, courierDoc] = await Promise.all([
        fetch(
          `https://firestore.googleapis.com/v1/${firestore.documentName(`deliveries/${deliveryId}`)}`,
          { method: 'GET', headers: { Authorization: `Bearer ${rawIdToken}` } }
        ),
        firestore.getDocument(`users/${courierUid}`, rawIdToken).catch(() => null),
      ]);

      if (rawDocRes.status === 404) {
        throw new RpcApiError(404, 'NOT_FOUND', 'ไม่พบรายการจัดส่ง');
      }
      if (!rawDocRes.ok) {
        throw new Error(`Firestore GET error (${rawDocRes.status})`);
      }

      const rawDocJson = (await rawDocRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      const existingFields = rawDocJson.fields ?? {};
      const currentStatus = String(existingFields.status?.stringValue ?? '');
      if (currentStatus !== 'READY_FOR_DELIVERY') {
        throw new RpcApiError(
          400,
          'INVALID_DELIVERY_STATE',
          'มอบหมายได้เฉพาะรายการที่สถานะพร้อมนำส่ง (READY_FOR_DELIVERY)'
        );
      }
      if (
        !courierDoc ||
        String(courierDoc.data.accountStatus ?? '') !== 'ACTIVE' ||
        String(courierDoc.data.role ?? '') !== 'Delivery Staff'
      ) {
        throw new RpcApiError(
          400,
          'INVALID_COURIER',
          'ผู้รับมอบหมายต้องเป็น Delivery Staff ที่สถานะ ACTIVE'
        );
      }

      const courierName = sanitizeText(courierDoc.data.name, 100);
      const mergedFields: Record<string, unknown> = {
        ...existingFields,
        ...toFirestoreFields({ assignedCourier: courierName }),
      };

      const eventId = generateAutoId();
      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}`),
              fields: mergedFields,
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true },
          },
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}/events/${eventId}`),
              fields: toFirestoreFields({
                state: currentStatus,
                title: 'มอบหมายเจ้าหน้าที่นำส่ง',
                actorUid: ctx.uid,
                actorName: sanitizeText(ctx.name || 'เจ้าหน้าที่ Hub', 100),
                actorRole: sanitizeText(ctx.role, 60),
                location: 'Central Hub',
                remark: `มอบหมายให้ ${courierName}`,
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ],
        rawIdToken
      );

      const assignedAt = privateStore.recordCourierAssignment(deliveryId, courierUid, courierName);
      auditLogger.record({
        action: 'DELIVERY_ASSIGNED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Assigned courier ${courierUid} to delivery`,
      });

      return { deliveryId, courierUid, courierName, assignedAt };
    }

    case 'deliveries.proofOfDelivery': {
      requireActiveUser(ctx);
      const deliveryId = String(payload.deliveryId ?? '');
      if (!isValidResourceId(deliveryId)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการจัดส่งไม่ถูกต้อง');
      }

      const rawDocRes = await fetch(
        `https://firestore.googleapis.com/v1/${firestore.documentName(`deliveries/${deliveryId}`)}`,
        { method: 'GET', headers: { Authorization: `Bearer ${rawIdToken}` } }
      );
      if (rawDocRes.status === 404) {
        throw new RpcApiError(404, 'NOT_FOUND', 'ไม่พบรายการจัดส่ง');
      }
      if (!rawDocRes.ok) {
        throw new Error(`Firestore GET error (${rawDocRes.status})`);
      }

      const rawDocJson = (await rawDocRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      const existingFields = rawDocJson.fields ?? {};
      const recipientEmail = String(existingFields.recipientEmail?.stringValue ?? '')
        .trim()
        .toLowerCase();
      const expectedRecipientName = String(existingFields.recipientName?.stringValue ?? '').trim();
      const currentStatus = String(existingFields.status?.stringValue ?? '');
      const trackingNo = String(existingFields.trackingNo?.stringValue ?? deliveryId);
      const destinationDepartment = String(
        existingFields.destinationDepartment?.stringValue ?? 'ปลายทาง'
      );

      if (!recipientEmail || recipientEmail !== ctx.email.toLowerCase()) {
        throw new RpcApiError(
          403,
          'RECIPIENT_MISMATCH',
          'บัญชีนี้ไม่ใช่อีเมลผู้รับที่ระบุในรายการ'
        );
      }
      if (currentStatus !== 'OUT_FOR_DELIVERY') {
        throw new RpcApiError(
          400,
          'INVALID_DELIVERY_STATE',
          'รายการต้องอยู่ในสถานะอยู่ระหว่างนำส่ง (OUT_FOR_DELIVERY) ก่อนยืนยันรับ'
        );
      }

      const recipientName = sanitizeText(payload.recipientName, 100);
      if (
        !recipientName ||
        recipientName.toLowerCase() !== expectedRecipientName.toLowerCase()
      ) {
        throw new RpcApiError(
          400,
          'RECIPIENT_NAME_MISMATCH',
          'ชื่อผู้ยืนยันรับไม่ตรงกับข้อมูลผู้รับในรายการ'
        );
      }

      const dataUrl = String(payload.signatureDataUrl ?? '');
      const match = dataUrl.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        throw new RpcApiError(400, 'INVALID_SIGNATURE', 'รูปแบบลายเซ็นไม่ถูกต้อง');
      }
      const bytes = Buffer.from(match[2], 'base64');
      if (bytes.length > 1_000_000) {
        throw new RpcApiError(400, 'SIGNATURE_TOO_LARGE', 'ไฟล์ลายเซ็นมีขนาดใหญ่เกินกำหนด');
      }

      const ext = match[1] === 'png' ? 'png' : 'jpg';
      const savedFileName = privateStore.savePrivateFile(`POD-${trackingNo}`, ext, bytes);
      const signedAt = new Date().toISOString();
      const remark = sanitizeText(payload.remark, 300);

      // Update Firestore status -> DELIVERED + immutable event
      const mergedFields: Record<string, unknown> = {
        ...existingFields,
        ...toFirestoreFields({ status: 'DELIVERED' }),
      };
      const eventId = generateAutoId();

      try {
        await firestore.commitWrites(
          [
            {
              update: {
                name: firestore.documentName(`deliveries/${deliveryId}`),
                fields: mergedFields,
              },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: true },
            },
            {
              update: {
                name: firestore.documentName(`deliveries/${deliveryId}/events/${eventId}`),
                fields: toFirestoreFields({
                  state: 'DELIVERED',
                  title: 'ผู้รับยืนยันรับรายการเรียบร้อยแล้ว',
                  actorUid: ctx.uid,
                  actorName: sanitizeText(ctx.name || recipientName, 100),
                  actorRole: sanitizeText(ctx.role, 60),
                  location: sanitizeText(destinationDepartment, 120),
                  remark: remark || 'บันทึกหลักฐานการรับมอบแล้ว',
                }),
              },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            },
          ],
          rawIdToken
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.includes('PERMISSION_DENIED') || message.includes('(403)')) {
          throw new RpcApiError(
            403,
            'RULES_REVIEW_REQUIRED',
            'กฎ Firestore ปัจจุบันยังไม่อนุญาตให้บัญชีผู้รับเปลี่ยนสถานะ DELIVERED โดยตรง (ต้องตรวจสอบและอนุมัติ firestore.rules.proposed ก่อน)'
          );
        }
        throw err;
      }

      privateStore.saveProof({
        deliveryId,
        recipientUid: ctx.uid,
        recipientName,
        signedAt,
        fileName: savedFileName,
        mimeType: `image/${match[1]}`,
        remark: remark || undefined,
      });

      auditLogger.record({
        action: 'PROOF_OF_DELIVERY_SIGNED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Signed proof of delivery for ${trackingNo}`,
      });

      return {
        deliveryId,
        status: 'DELIVERED',
        signedAt,
        signatureFileId: savedFileName,
      };
    }

    case 'deliveries.proof.get': {
      requireActiveUser(ctx);
      const deliveryId = String(payload.deliveryId ?? '');
      if (!isValidResourceId(deliveryId)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการจัดส่งไม่ถูกต้อง');
      }

      const delivery = await firestore.getDocument(`deliveries/${deliveryId}`, rawIdToken);
      if (!delivery || !canReadDelivery(ctx, delivery.data)) {
        throw new RpcApiError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์ดูหลักฐานการรับมอบ');
      }

      const proof = privateStore.getProof(deliveryId);
      if (!proof) {
        return { found: false };
      }

      const base64 = privateStore.readPrivateFileBase64(proof.fileName);
      if (!base64) {
        return { found: false };
      }

      return {
        found: true,
        recipientName: proof.recipientName,
        signedAt: proof.signedAt,
        dataUrl: `data:${proof.mimeType};base64,${base64}`,
      };
    }

    case 'deliveries.attachment.upload': {
      requireActiveUser(ctx);
      const deliveryId = String(payload.deliveryId ?? '');
      if (!isValidResourceId(deliveryId)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการจัดส่งไม่ถูกต้อง');
      }

      const delivery = await firestore.getDocument(`deliveries/${deliveryId}`, rawIdToken);
      if (!delivery || !canReadDelivery(ctx, delivery.data)) {
        throw new RpcApiError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์แนบไฟล์ในรายการนี้');
      }

      const dataUrl = String(payload.dataUrl ?? '');
      const match = dataUrl.match(
        /^data:(application\/pdf|image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/
      );
      if (!match) {
        throw new RpcApiError(400, 'INVALID_FILE', 'รองรับเฉพาะไฟล์ PDF, PNG และ JPEG');
      }
      const bytes = Buffer.from(match[2], 'base64');
      if (bytes.length > 8 * 1024 * 1024) {
        throw new RpcApiError(400, 'FILE_TOO_LARGE', 'ไฟล์ต้องมีขนาดไม่เกิน 8 MB');
      }

      const ext =
        match[1] === 'application/pdf' ? 'pdf' : match[1] === 'image/png' ? 'png' : 'jpg';
      const trackingNo = sanitizeText(delivery.data.trackingNo || deliveryId, 32);
      const savedFileName = privateStore.savePrivateFile(`ATT-${trackingNo}`, ext, bytes);
      const attachmentId = generateAutoId();
      const createdAt = new Date().toISOString();

      privateStore.saveAttachmentMeta({
        attachmentId,
        deliveryId,
        fileName: savedFileName,
        mimeType: match[1],
        sizeBytes: bytes.length,
        uploadedBy: ctx.uid,
        createdAt,
      });

      auditLogger.record({
        action: 'DELIVERY_ATTACHMENT_UPLOADED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Stored private attachment (${bytes.length} bytes)`,
      });

      return {
        attachmentId,
        fileName: savedFileName,
        sizeBytes: bytes.length,
        access: 'PRIVATE',
      };
    }

    case 'admin.users.list': {
      requireAdminUser(ctx);
      const docs = await firestore.listCollection('users', rawIdToken, 100);
      const users = docs.map((d) => ({
        uid: String(d.data.uid ?? d.id),
        name: String(d.data.name ?? ''),
        email: String(d.data.email ?? ''),
        department: String(d.data.department ?? ''),
        role: String(d.data.role ?? 'Sender'),
        accountStatus: String(d.data.accountStatus ?? 'PENDING'),
        pdpaAccepted: Boolean(d.data.pdpaAccepted),
      }));

      auditLogger.record({
        action: 'ADMIN_USERS_LISTED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: 'users',
        outcome: 'SUCCESS',
        summary: `Listed ${users.length} registered users`,
      });
      return users;
    }

    case 'admin.users.update': {
      requireAdminUser(ctx);
      const targetUid = String(payload.uid ?? '');
      if (!isValidResourceId(targetUid)) {
        throw new RpcApiError(400, 'INVALID_ID', 'UID ผู้ใช้งานไม่ถูกต้อง');
      }

      const role = String(payload.role ?? '') as AuthoritativeRole;
      const accountStatus = String(payload.accountStatus ?? '') as AccountStatus;
      if (!VALID_ROLES.includes(role) || !VALID_ACCOUNT_STATUSES.includes(accountStatus)) {
        throw new RpcApiError(400, 'VALIDATION_ERROR', 'บทบาทหรือสถานะบัญชีไม่ถูกต้อง');
      }
      if (targetUid === ctx.uid && accountStatus === 'PENDING') {
        throw new RpcApiError(
          400,
          'SELF_LOCKOUT',
          'ไม่สามารถระงับบัญชีผู้ดูแลที่กำลังใช้งานได้'
        );
      }
      if (targetUid === ctx.uid && role !== 'System Admin') {
        throw new RpcApiError(
          400,
          'SELF_DEMOTION',
          'ไม่สามารถลดบทบาทผู้ดูแลระบบของบัญชีที่กำลังใช้งานได้'
        );
      }

      const rawDocRes = await fetch(
        `https://firestore.googleapis.com/v1/${firestore.documentName(`users/${targetUid}`)}`,
        { method: 'GET', headers: { Authorization: `Bearer ${rawIdToken}` } }
      );
      if (rawDocRes.status === 404) {
        throw new RpcApiError(404, 'NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
      }
      if (!rawDocRes.ok) {
        throw new Error(`Firestore GET error (${rawDocRes.status})`);
      }

      const rawDocJson = (await rawDocRes.json()) as {
        fields?: Record<string, Record<string, unknown>>;
      };
      const mergedFields: Record<string, unknown> = {
        ...(rawDocJson.fields ?? {}),
        ...toFirestoreFields({ role, accountStatus }),
      };

      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`users/${targetUid}`),
              fields: mergedFields,
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true },
          },
        ],
        rawIdToken
      );

      auditLogger.record({
        action: 'ADMIN_USER_ROLE_UPDATED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `users/${targetUid}`,
        outcome: 'SUCCESS',
        summary: `Updated user role=${role}, status=${accountStatus}`,
      });

      return { uid: targetUid, updated: true };
    }

    case 'admin.users.linkLine': {
      requireAdminUser(ctx);
      const targetUid = String(payload.uid ?? '');
      if (!isValidResourceId(targetUid)) {
        throw new RpcApiError(400, 'INVALID_ID', 'UID ผู้ใช้งานไม่ถูกต้อง');
      }
      const lineUserId = String(payload.lineUserId ?? '').trim();
      if (!/^U[0-9a-f]{32}$/i.test(lineUserId)) {
        throw new RpcApiError(
          400,
          'INVALID_LINE_ID',
          'LINE User ID ต้องเป็นรูปแบบ U ตามที่ LINE กำหนด'
        );
      }
      const targetUser = await firestore.getDocument(`users/${targetUid}`, rawIdToken);
      if (!targetUser) {
        throw new RpcApiError(404, 'NOT_FOUND', 'ไม่พบผู้ใช้งาน');
      }

      privateStore.linkLineUser(targetUid, lineUserId, ctx.uid);
      auditLogger.record({
        action: 'ADMIN_LINE_LINKED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `userIntegrations/${targetUid}`,
        outcome: 'SUCCESS',
        summary: 'Linked LINE User ID via Private API',
      });
      return { uid: targetUid, linked: true };
    }

    case 'admin.departments.list': {
      requireAdminUser(ctx);
      const docs = await firestore.listCollection('departments', rawIdToken, 100);
      return docs.map((d) => ({
        id: d.id,
        code: String(d.data.code ?? ''),
        name: String(d.data.name ?? ''),
        building: String(d.data.building ?? ''),
        active: Boolean(d.data.active),
      }));
    }

    case 'admin.departments.upsert': {
      requireAdminUser(ctx);
      const id = String(payload.id || generateAutoId());
      if (!isValidResourceId(id)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสเอกสารหน่วยงานไม่ถูกต้อง');
      }
      const code = sanitizeText(payload.code, 32).toUpperCase();
      const name = sanitizeText(payload.name, 120);
      const building = sanitizeText(payload.building, 100);
      const active = payload.active !== false;

      if (!/^[A-Z0-9_-]{2,32}$/.test(code) || name.length < 2 || !building) {
        throw new RpcApiError(400, 'VALIDATION_ERROR', 'ข้อมูลหน่วยงานไม่ถูกต้อง');
      }

      const rawDocRes = await fetch(
        `https://firestore.googleapis.com/v1/${firestore.documentName(`departments/${id}`)}`,
        { method: 'GET', headers: { Authorization: `Bearer ${rawIdToken}` } }
      );
      const exists = rawDocRes.ok;
      const existingFields = exists
        ? (((await rawDocRes.json()) as { fields?: Record<string, unknown> }).fields ?? {})
        : {};

      const mergedFields: Record<string, unknown> = {
        ...existingFields,
        ...toFirestoreFields({ code, name, building, active }),
      };

      await firestore.commitWrites(
        [
          {
            update: {
              name: firestore.documentName(`departments/${id}`),
              fields: mergedFields,
            },
            updateTransforms: exists
              ? [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
              : [
                  { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
                  { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
                ],
            currentDocument: { exists },
          },
        ],
        rawIdToken
      );

      auditLogger.record({
        action: 'ADMIN_DEPARTMENT_UPSERTED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `departments/${id}`,
        outcome: 'SUCCESS',
        summary: `Saved department ${code}`,
      });

      return { id, saved: true };
    }

    case 'admin.settings.get': {
      requireAdminUser(ctx);
      return privateStore.getSettings();
    }

    case 'admin.settings.update': {
      requireAdminUser(ctx);
      privateStore.updateSettings(
        {
          notificationsEnabled: Boolean(payload.notificationsEnabled),
          maintenanceMode: Boolean(payload.maintenanceMode),
        },
        ctx.uid
      );
      auditLogger.record({
        action: 'ADMIN_SETTINGS_UPDATED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: 'systemSettings/general',
        outcome: 'SUCCESS',
        summary: `Updated settings (notifications=${Boolean(payload.notificationsEnabled)}, maintenance=${Boolean(payload.maintenanceMode)})`,
      });
      return { saved: true };
    }

    case 'admin.seedSamples': {
      requireAdminUser(ctx);
      const actorName = sanitizeText(ctx.name || 'System Admin', 100);
      const originDept = sanitizeText(ctx.department || 'สำนักเทคโนโลยีสารสนเทศ (ตัวอย่าง)', 120);
      const samples = [
        {
          itemType: 'DOCUMENT',
          description: 'เอกสารตัวอย่างสำหรับทดสอบ Hub',
          recipientName: 'ผู้รับตัวอย่าง A',
          destinationDepartment: 'สำนักทะเบียนและประมวลผล (ตัวอย่าง)',
        },
        {
          itemType: 'PARCEL',
          description: 'พัสดุสำนักงานตัวอย่าง',
          recipientName: 'ผู้รับตัวอย่าง B',
          destinationDepartment: 'ฝ่ายการเงินและบัญชี (ตัวอย่าง)',
        },
        {
          itemType: 'EQUIPMENT',
          description: 'อุปกรณ์สำนักงานตัวอย่าง',
          recipientName: 'ผู้รับตัวอย่าง C',
          destinationDepartment: 'คณะนิเทศศาสตร์ (ตัวอย่าง)',
        },
      ];

      const writes: Array<Record<string, unknown>> = [];
      for (const sample of samples) {
        const deliveryId = generateAutoId();
        const eventId = generateAutoId();
        writes.push(
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}`),
              fields: toFirestoreFields({
                trackingNo: generateTrackingNo(),
                itemType: sample.itemType,
                description: sample.description,
                urgent: false,
                senderUid: ctx.uid,
                senderName: actorName,
                originDepartment: originDept,
                recipientName: sample.recipientName,
                destinationDepartment: sample.destinationDepartment,
                status: 'PENDING_DROP_OFF',
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
          {
            update: {
              name: firestore.documentName(`deliveries/${deliveryId}/events/${eventId}`),
              fields: toFirestoreFields({
                state: 'PENDING_DROP_OFF',
                title: 'สร้างรายการทดสอบ',
                actorUid: ctx.uid,
                actorName,
                actorRole: 'System Admin',
                location: originDept,
                remark: 'รายการทดสอบที่สร้างโดยผู้ดูแลระบบ',
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          }
        );
      }

      await firestore.commitWrites(writes, rawIdToken);
      auditLogger.record({
        action: 'ADMIN_SAMPLE_DELIVERIES_SEEDED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: 'deliveries',
        outcome: 'SUCCESS',
        summary: `Seeded ${samples.length} sample deliveries`,
      });

      return { created: samples.length };
    }

    case 'admin.auditLogs': {
      requireAdminUser(ctx);
      const limitParam = Number(payload.limit ?? 50);
      const safeLimit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
      return auditLogger.listRecent(safeLimit);
    }

    case 'reports.summary': {
      requireAdminUser(ctx);
      const from = payload.from
        ? new Date(String(payload.from))
        : new Date(Date.now() - 30 * 86400000);
      const to = payload.to ? new Date(String(payload.to)) : new Date();
      if (payload.to && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.to))) {
        to.setHours(23, 59, 59, 999);
      }
      if (
        Number.isNaN(from.getTime()) ||
        Number.isNaN(to.getTime()) ||
        from > to ||
        to.getTime() - from.getTime() > 366 * 86400000
      ) {
        throw new RpcApiError(
          400,
          'INVALID_PERIOD',
          'ช่วงวันที่ไม่ถูกต้องหรือยาวเกิน 366 วัน'
        );
      }

      const docs = await firestore.listCollection('deliveries', rawIdToken, 500);
      const byStatus: Record<string, number> = {};
      const byDept: Record<string, number> = {};
      let total = 0;

      for (const doc of docs) {
        const createdRaw = String(doc.data.createdAt ?? '');
        const created = new Date(createdRaw || 0);
        if (created < from || created > to) continue;
        total += 1;
        const st = String(doc.data.status || 'UNKNOWN');
        byStatus[st] = (byStatus[st] ?? 0) + 1;
        const dept = String(doc.data.destinationDepartment || 'ไม่ระบุหน่วยงาน');
        byDept[dept] = (byDept[dept] ?? 0) + 1;
      }

      auditLogger.record({
        action: 'ADMIN_REPORT_GENERATED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: '/api/rpc:reports.summary',
        outcome: 'SUCCESS',
        summary: `Generated delivery summary report (${total} records)`,
      });

      return {
        total,
        byStatus,
        byDepartment: Object.keys(byDept)
          .map((department) => ({ department, count: byDept[department] }))
          .sort((a, b) => b.count - a.count),
        period: { from: from.toISOString(), to: to.toISOString() },
        truncated: docs.length >= 500,
      };
    }

    case 'notifications.send': {
      requireActiveUser(ctx);
      const deliveryId = String(payload.deliveryId ?? '');
      if (!isValidResourceId(deliveryId)) {
        throw new RpcApiError(400, 'INVALID_ID', 'รหัสรายการจัดส่งไม่ถูกต้อง');
      }
      const delivery = await firestore.getDocument(`deliveries/${deliveryId}`, rawIdToken);
      if (!delivery || !canReadDelivery(ctx, delivery.data)) {
        throw new RpcApiError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์ส่งแจ้งเตือนรายการนี้');
      }

      const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
      const senderUid = String(delivery.data.senderUid ?? '');
      const lineUserId = senderUid ? privateStore.getLineUserId(senderUid) : null;
      const enabled = settings.notificationsEnabled;

      let sent = false;
      if (enabled && lineToken && lineUserId) {
        const trackingNo = sanitizeText(delivery.data.trackingNo, 32);
        const statusText = STATUS_LABELS_TH[String(delivery.data.status ?? '')] || 'อัปเดตสถานะ';
        const res = await fetch('https://api.line.me/v2/bot/message/push', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${lineToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: lineUserId,
            messages: [
              {
                type: 'text',
                text: `BU Smart Delivery · ${trackingNo}\nสถานะล่าสุด: ${statusText}`,
              },
            ],
          }),
        });
        sent = res.ok;
      }

      auditLogger.record({
        action: 'NOTIFICATION_DISPATCHED',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `deliveries/${deliveryId}`,
        outcome: 'SUCCESS',
        summary: `Notification requested (sent=${sent})`,
      });

      return {
        queued: true,
        sent,
        channel: sent ? 'LINE' : 'IN_APP',
      };
    }

    default:
      throw new RpcApiError(404, 'UNKNOWN_ACTION', `ไม่รองรับคำสั่ง ${sanitizeText(action, 60)}`);
  }
}

export function formatRpcErrorResponse(
  err: unknown,
  requestId?: string
): { status: number; body: { ok: false; error: { code: string; message: string }; requestId?: string } } {
  if (err instanceof RpcApiError) {
    return {
      status: err.status,
      body: {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
        },
        ...(requestId ? { requestId } : {}),
      },
    };
  }

  return {
    status: 400,
    body: {
      ok: false,
      error: {
        code: 'RPC_ERROR',
        message: sanitizeErrorForClient(err, 'ไม่สามารถดำเนินการได้ในขณะนี้'),
      },
      ...(requestId ? { requestId } : {}),
    },
  };
}
