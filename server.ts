import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  AuditLogger,
  createCertFetcher,
  DEFAULT_BOOTSTRAP_ADMIN_EMAIL,
  FirestoreRestClient,
  isAllowedUniversityEmail,
  isValidResourceId,
  resolveAuthoritativeUserContext,
  sanitizeErrorForClient,
  sanitizeText,
  SlidingWindowRateLimiter,
  toFirestoreFields,
  verifyFirebaseIdToken,
} from './server/security.ts';
import type {
  AccountStatus,
  AuthoritativeRole,
  AuthoritativeUserContext,
  VerifiedFirebaseToken,
} from './server/security.ts';
import { PrivateDataStore } from './server/privateStore.ts';
import { dispatchPrivateRpcAction, formatRpcErrorResponse } from './server/rpcHandler.ts';

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseConfigFile;

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId;
const BOOTSTRAP_ADMIN_EMAIL =
  process.env.BOOTSTRAP_ADMIN_EMAIL || DEFAULT_BOOTSTRAP_ADMIN_EMAIL;
const PORT = Number(process.env.PORT || 3000);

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

const STARTER_DEPARTMENTS = [
  {
    id: 'dept-01',
    code: 'IT-DEMO',
    name: 'สำนักเทคโนโลยีสารสนเทศ (ตัวอย่าง)',
    building: 'อาคาร A3 ชั้น 2',
    active: true,
  },
  {
    id: 'dept-02',
    code: 'REG-DEMO',
    name: 'สำนักทะเบียนและประมวลผล (ตัวอย่าง)',
    building: 'อาคาร A8 ชั้น 1',
    active: true,
  },
  {
    id: 'dept-03',
    code: 'FIN-DEMO',
    name: 'ฝ่ายการเงินและบัญชี (ตัวอย่าง)',
    building: 'อาคาร A1 ชั้น 3',
    active: true,
  },
  {
    id: 'dept-04',
    code: 'LIB-DEMO',
    name: 'หอสมุดกลาง (ตัวอย่าง)',
    building: 'อาคาร C6 ชั้น 1',
    active: true,
  },
  {
    id: 'dept-05',
    code: 'HR-DEMO',
    name: 'ฝ่ายทรัพยากรบุคคล (ตัวอย่าง)',
    building: 'อาคาร A1 ชั้น 4',
    active: true,
  },
  {
    id: 'dept-06',
    code: 'FAC-BU-DEMO',
    name: 'คณะบริหารธุรกิจ (ตัวอย่าง)',
    building: 'อาคาร B4 ชั้น 2',
    active: true,
  },
  {
    id: 'dept-07',
    code: 'FAC-COMM-DEMO',
    name: 'คณะนิเทศศาสตร์ (ตัวอย่าง)',
    building: 'อาคาร C2 ชั้น 1',
    active: false,
  },
];

const STARTER_DELIVERIES = [
  {
    itemType: 'DOCUMENT',
    description: 'แฟ้มเอกสารอนุมัติงบประมาณโครงการประจำภาคเรียน (ตัวอย่าง)',
    urgent: true,
    originDepartment: 'สำนักเทคโนโลยีสารสนเทศ (ตัวอย่าง)',
    recipientName: 'สุชาดา จำลอง',
    destinationDepartment: 'ฝ่ายการเงินและบัญชี (ตัวอย่าง)',
  },
  {
    itemType: 'PARCEL',
    description: 'กล่องพัสดุชุดอุปกรณ์ต้อนรับนักศึกษาใหม่ 2 กล่อง (ตัวอย่าง)',
    urgent: false,
    originDepartment: 'สำนักทะเบียนและประมวลผล (ตัวอย่าง)',
    recipientName: 'วรัญญา ตัวอย่าง',
    destinationDepartment: 'คณะบริหารธุรกิจ (ตัวอย่าง)',
  },
  {
    itemType: 'EQUIPMENT',
    description: 'ชุดสายเชื่อมต่อโปรเจกเตอร์และไมโครโฟนสำรอง (ตัวอย่าง)',
    urgent: true,
    originDepartment: 'สำนักเทคโนโลยีสารสนเทศ (ตัวอย่าง)',
    recipientName: 'ธนากร ทดลอง',
    destinationDepartment: 'หอสมุดกลาง (ตัวอย่าง)',
  },
  {
    itemType: 'DOCUMENT',
    description: 'ซองเอกสารสัญญาจ้างอาจารย์พิเศษ ฉบับปิดผนึก (ตัวอย่าง)',
    urgent: false,
    originDepartment: 'ฝ่ายทรัพยากรบุคคล (ตัวอย่าง)',
    recipientName: 'พรทิพย์ สาธิต',
    destinationDepartment: 'สำนักทะเบียนและประมวลผล (ตัวอย่าง)',
  },
];

interface AuthenticatedRequest extends Request {
  authToken?: VerifiedFirebaseToken;
  rawIdToken?: string;
  userContext?: AuthoritativeUserContext;
}

const getGoogleCerts = createCertFetcher();
const firestore = new FirestoreRestClient(PROJECT_ID, DATABASE_ID);
const rateLimiter = new SlidingWindowRateLimiter(60_000, 90);
const auditLogger = new AuditLogger(path.resolve(process.cwd(), '.data'));
const privateStore = new PrivateDataStore(path.resolve(process.cwd(), '.data'));

function generateTrackingNo(): string {
  const randomDigits = crypto.randomInt(1000, 9999);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let alpha = '';
  for (let i = 0; i < 3; i += 1) {
    alpha += chars[crypto.randomInt(0, chars.length)];
  }
  return `BU-${alpha}-${randomDigits}`;
}

function generateFirestoreAutoId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function applySecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

function enforceHttpsInProd(req: Request, res: Response, next: NextFunction): void {
  if (process.env.NODE_ENV === 'production') {
    const forwardedProto = req.headers['x-forwarded-proto'];
    if (typeof forwardedProto === 'string' && forwardedProto.toLowerCase() !== 'https') {
      res.status(403).json({
        error: 'HTTPS_REQUIRED',
        message: 'ระบบปิดอนุญาตให้เชื่อมต่อเฉพาะผ่าน HTTPS เท่านั้น',
      });
      return;
    }
  }
  next();
}

function applyRateLimit(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || 'unknown';
  const result = rateLimiter.check(`ip:${clientIp}`);
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    auditLogger.record({
      action: 'RATE_LIMIT_EXCEEDED',
      actorUid: 'unknown',
      actorRole: 'Anonymous',
      targetPath: req.path,
      outcome: 'DENIED',
      summary: 'Blocked excessive API requests via rate limiter',
    });
    res.status(429).json({
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'เรียกใช้งาน API ถี่เกินกำหนด กรุณารอสักครู่แล้วลองใหม่',
    });
    return;
  }
  next();
}

async function requireClosedSystemAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'ต้องเข้าสู่ระบบด้วยบัญชี @bu.ac.th และแนบโทเค็นยืนยันตัวตนก่อนใช้งาน API',
    });
    return;
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'โทเค็นยืนยันตัวตนไม่ถูกต้อง',
    });
    return;
  }

  try {
    const verified = await verifyFirebaseIdToken(rawToken, {
      expectedProjectId: PROJECT_ID,
      getCerts: getGoogleCerts,
    });

    if (!isAllowedUniversityEmail(verified.email)) {
      auditLogger.record({
        action: 'AUTH_DOMAIN_REJECTED',
        actorUid: verified.uid,
        actorRole: 'External',
        targetPath: req.path,
        outcome: 'DENIED',
        summary: 'Rejected non-@bu.ac.th account on private API',
      });
      res.status(403).json({
        error: 'DOMAIN_FORBIDDEN',
        message: 'ระบบปิดอนุญาตเฉพาะบัญชีอีเมลมหาวิทยาลัยกรุงเทพ (@bu.ac.th) เท่านั้น',
      });
      return;
    }

    const userLimit = rateLimiter.check(`uid:${verified.uid}`);
    if (!userLimit.allowed) {
      res.setHeader('Retry-After', String(userLimit.retryAfterSeconds));
      res.status(429).json({
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'บัญชีของคุณเรียกใช้งาน API ถี่เกินกำหนด กรุณารอสักครู่',
      });
      return;
    }

    const userContext = await resolveAuthoritativeUserContext(
      verified,
      rawToken,
      firestore,
      BOOTSTRAP_ADMIN_EMAIL
    );

    req.authToken = verified;
    req.rawIdToken = rawToken;
    req.userContext = userContext;
    next();
  } catch {
    res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'ไม่สามารถยืนยันโทเค็นเข้าสู่ระบบได้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
    });
  }
}

function requireAdminRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const ctx = req.userContext;
  if (!ctx || !ctx.isAdmin) {
    auditLogger.record({
      action: 'AUTHZ_DENIED',
      actorUid: ctx?.uid ?? 'unknown',
      actorRole: ctx?.role ?? 'Unknown',
      targetPath: req.path,
      outcome: 'DENIED',
      summary: 'Rejected non-admin caller on System Admin endpoint',
    });
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'เฉพาะผู้ดูแลระบบ (System Admin) เท่านั้นที่สามารถใช้งานส่วนนี้ได้',
    });
    return;
  }
  next();
}

function requireStaffOrAdminRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const ctx = req.userContext;
  if (!ctx || !ctx.isStaffOrAdmin) {
    auditLogger.record({
      action: 'AUTHZ_DENIED',
      actorUid: ctx?.uid ?? 'unknown',
      actorRole: ctx?.role ?? 'Unknown',
      targetPath: req.path,
      outcome: 'DENIED',
      summary: 'Rejected non-staff caller on Hub/AI endpoint',
    });
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'เฉพาะเจ้าหน้าที่ที่ได้รับอนุมัติ (ACTIVE) หรือผู้ดูแลระบบเท่านั้น',
    });
    return;
  }
  next();
}

function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);

  const apiRouter = express.Router();
  apiRouter.use(enforceHttpsInProd);
  apiRouter.use(applyRateLimit);
  apiRouter.use(requireClosedSystemAuth);

  // Unified Private RPC endpoint supporting Modules 1-8 actions (authenticated first before 12MB upload parse)
  apiRouter.post(
    '/rpc',
    express.json({ limit: '12mb' }),
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const rawIdToken = req.rawIdToken!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const action = typeof body.action === 'string' ? body.action.trim() : '';
      const payload =
        body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
          ? (body.payload as Record<string, unknown>)
          : {};
      const requestId = typeof body.requestId === 'string' ? sanitizeText(body.requestId, 64) : undefined;

      if (!action) {
        res.status(400).json({
          ok: false,
          error: { code: 'VALIDATION_ERROR', message: 'ไม่ระบุคำสั่ง Private API' },
          ...(requestId ? { requestId } : {}),
        });
        return;
      }

      try {
        const data = await dispatchPrivateRpcAction(action, payload, ctx, rawIdToken, {
          firestore,
          auditLogger,
          privateStore,
        });
        res.json({
          ok: true,
          data,
          ...(requestId ? { requestId } : {}),
        });
      } catch (err) {
        const formatted = formatRpcErrorResponse(err, requestId);
        res.status(formatted.status).json(formatted.body);
      }
    }
  );

  apiRouter.use(express.json({ limit: '64kb' }));

  // 1. Session & Authoritative DB RBAC verification
  apiRouter.get('/session', (req: AuthenticatedRequest, res: Response) => {
    const ctx = req.userContext!;
    auditLogger.record({
      action: 'SESSION_VERIFIED',
      actorUid: ctx.uid,
      actorRole: ctx.role,
      targetPath: '/api/session',
      outcome: 'SUCCESS',
      summary: `Verified @bu.ac.th session (registered=${ctx.registered}, status=${ctx.accountStatus})`,
    });

    res.json({
      uid: ctx.uid,
      name: ctx.name,
      department: ctx.department,
      role: ctx.role,
      accountStatus: ctx.accountStatus,
      registered: ctx.registered,
      isAdmin: ctx.isAdmin,
      isStaffOrAdmin: ctx.isStaffOrAdmin,
      allowedDomain: '@bu.ac.th',
    });
  });

  // 2. Register user profile (Server forces least-privilege role/status unless bootstrap admin)
  apiRouter.post('/users/register', async (req: AuthenticatedRequest, res: Response) => {
    const ctx = req.userContext!;
    const rawIdToken = req.rawIdToken!;
    const body = req.body as Record<string, unknown>;

    const cleanName = sanitizeText(body.name, 100);
    const cleanDepartment = sanitizeText(body.department, 120);
    const pdpaAccepted = body.pdpaAccepted === true;

    if (!cleanName || !cleanDepartment || !pdpaAccepted) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'กรุณากรอกชื่อ หน่วยงาน และยอมรับประกาศ PDPA ให้ครบถ้วน',
      });
      return;
    }

    const assignedRole: AuthoritativeRole = ctx.isAdmin ? 'System Admin' : 'Sender';
    const assignedStatus: AccountStatus = ctx.isAdmin ? 'ACTIVE' : 'PENDING';

    try {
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

      res.status(201).json({
        uid: ctx.uid,
        name: cleanName,
        email: ctx.email,
        department: cleanDepartment,
        role: assignedRole,
        accountStatus: assignedStatus,
        pdpaAccepted: true,
      });
    } catch (err) {
      auditLogger.record({
        action: 'USER_REGISTER_ERROR',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: `users/${ctx.uid}`,
        outcome: 'ERROR',
        summary: 'Failed to persist user registration',
      });
      res.status(400).json({
        error: 'REGISTRATION_FAILED',
        message: sanitizeErrorForClient(err, 'ไม่สามารถบันทึกการลงทะเบียนได้'),
      });
    }
  });

  // 3. Create Delivery + Initial Event atomically
  apiRouter.post('/deliveries', async (req: AuthenticatedRequest, res: Response) => {
    const ctx = req.userContext!;
    const rawIdToken = req.rawIdToken!;
    const body = req.body as Record<string, unknown>;

    const itemType = String(body.itemType ?? '');
    if (!VALID_ITEM_TYPES.includes(itemType as (typeof VALID_ITEM_TYPES)[number])) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'ประเภทสิ่งของไม่ถูกต้อง',
      });
      return;
    }

    const description = sanitizeText(body.description, 300);
    const senderName = sanitizeText(body.senderName || ctx.name, 100);
    const originDepartment = sanitizeText(body.originDepartment, 120);
    const recipientName = sanitizeText(body.recipientName, 100);
    const destinationDepartment = sanitizeText(body.destinationDepartment, 120);
    const recipientEmail = sanitizeText(body.recipientEmail, 150);
    const note = sanitizeText(body.note, 300);
    const urgent = body.urgent === true;

    if (description.length < 4) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'รายละเอียดสิ่งของต้องมีความยาวอย่างน้อย 4 ตัวอักษร',
      });
      return;
    }
    if (!senderName || !originDepartment || !recipientName || !destinationDepartment) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'กรุณากรอกข้อมูลผู้ส่ง ผู้รับ และหน่วยงานให้ครบถ้วน',
      });
      return;
    }
    if (originDepartment === destinationDepartment) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'หน่วยงานปลายทางต้องแตกต่างจากหน่วยงานต้นทาง',
      });
      return;
    }
    if (recipientEmail && !recipientEmail.includes('@')) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'รูปแบบอีเมลผู้รับไม่ถูกต้อง',
      });
      return;
    }

    const deliveryId = generateFirestoreAutoId();
    const eventId = generateFirestoreAutoId();
    const trackingNo = generateTrackingNo();

    try {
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

      res.status(201).json({
        deliveryId,
        trackingNo,
      });
    } catch (err) {
      auditLogger.record({
        action: 'DELIVERY_CREATE_ERROR',
        actorUid: ctx.uid,
        actorRole: ctx.role,
        targetPath: 'deliveries',
        outcome: 'ERROR',
        summary: 'Failed to create delivery via Firestore commit',
      });
      res.status(400).json({
        error: 'CREATE_DELIVERY_FAILED',
        message: sanitizeErrorForClient(err, 'ไม่สามารถสร้างรายการจัดส่งได้'),
      });
    }
  });

  // 4. Update Delivery Status + Immutable Event atomically with DB-verified RBAC
  apiRouter.patch(
    '/deliveries/:deliveryId/status',
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const rawIdToken = req.rawIdToken!;
      const deliveryId = String(req.params.deliveryId ?? '');

      if (!isValidResourceId(deliveryId)) {
        res.status(400).json({
          error: 'INVALID_ID',
          message: 'รหัสรายการจัดส่งไม่ถูกต้อง',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const nextState = String(body.nextState ?? '');
      const remark = sanitizeText(body.remark, 300);

      if (!VALID_DELIVERY_STATES.includes(nextState as (typeof VALID_DELIVERY_STATES)[number])) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'สถานะจัดส่งที่เลือกไม่ถูกต้อง',
        });
        return;
      }

      try {
        const rawDocRes = await fetch(
          `https://firestore.googleapis.com/v1/${firestore.documentName(`deliveries/${deliveryId}`)}`,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${rawIdToken}` },
          }
        );
        if (rawDocRes.status === 404) {
          res.status(404).json({
            error: 'NOT_FOUND',
            message: 'ไม่พบรายการจัดส่งที่ต้องการอัปเดต',
          });
          return;
        }
        if (!rawDocRes.ok) {
          throw new Error(`Firestore GET error (${rawDocRes.status})`);
        }

        const rawDocJson = (await rawDocRes.json()) as {
          fields?: Record<string, Record<string, unknown>>;
        };
        const existingFields = rawDocJson.fields ?? {};
        const existingData = {
          trackingNo: String(existingFields.trackingNo?.stringValue ?? ''),
          status: String(existingFields.status?.stringValue ?? ''),
          senderUid: String(existingFields.senderUid?.stringValue ?? ''),
          destinationDepartment: String(existingFields.destinationDepartment?.stringValue ?? ''),
        };

        const currentStatus = existingData.status;
        const ownerUid = existingData.senderUid;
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
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'คุณไม่มีสิทธิ์เปลี่ยนสถานะรายการนี้ในขั้นตอนปัจจุบัน',
          });
          return;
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

        const eventId = generateFirestoreAutoId();
        const location =
          nextState === 'DELIVERED'
            ? existingData.destinationDepartment || 'ปลายทาง'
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
          summary: `Updated ${existingData.trackingNo || deliveryId} status ${currentStatus} -> ${nextState}`,
        });

        res.json({ ok: true, status: nextState });
      } catch (err) {
        auditLogger.record({
          action: 'DELIVERY_STATUS_ERROR',
          actorUid: ctx.uid,
          actorRole: ctx.role,
          targetPath: `deliveries/${deliveryId}`,
          outcome: 'ERROR',
          summary: 'Failed to update delivery status',
        });
        res.status(400).json({
          error: 'UPDATE_STATUS_FAILED',
          message: sanitizeErrorForClient(err, 'ไม่สามารถอัปเดตสถานะได้'),
        });
      }
    }
  );

  // 5. Admin: List Users
  apiRouter.get(
    '/admin/users',
    requireAdminRole,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      try {
        const docs = await firestore.listCollection('users', req.rawIdToken!, 50);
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

        res.json({ users });
      } catch (err) {
        res.status(400).json({
          error: 'LIST_USERS_FAILED',
          message: sanitizeErrorForClient(err, 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้'),
        });
      }
    }
  );

  // 6. Admin: Update User Role / Account Status
  apiRouter.patch(
    '/admin/users/:targetUid',
    requireAdminRole,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const rawIdToken = req.rawIdToken!;
      const targetUid = String(req.params.targetUid ?? '');

      if (!isValidResourceId(targetUid)) {
        res.status(400).json({ error: 'INVALID_ID', message: 'UID ผู้ใช้งานไม่ถูกต้อง' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const role = String(body.role ?? '') as AuthoritativeRole;
      const accountStatus = String(body.accountStatus ?? '') as AccountStatus;

      if (!VALID_ROLES.includes(role) || !VALID_ACCOUNT_STATUSES.includes(accountStatus)) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'บทบาทหรือสถานะบัญชีไม่ถูกต้อง',
        });
        return;
      }

      try {
        const rawDocRes = await fetch(
          `https://firestore.googleapis.com/v1/${firestore.documentName(`users/${targetUid}`)}`,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${rawIdToken}` },
          }
        );

        if (rawDocRes.status === 404) {
          res.status(404).json({ error: 'NOT_FOUND', message: 'ไม่พบข้อมูลผู้ใช้งาน' });
          return;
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

        res.json({ ok: true, uid: targetUid, role, accountStatus });
      } catch (err) {
        res.status(400).json({
          error: 'UPDATE_USER_FAILED',
          message: sanitizeErrorForClient(err, 'ไม่สามารถอัปเดตสิทธิ์ผู้ใช้งานได้'),
        });
      }
    }
  );

  // 7. Admin: Seed Starter Departments (Idempotent)
  apiRouter.post(
    '/admin/departments/seed',
    requireAdminRole,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const rawIdToken = req.rawIdToken!;

      try {
        const existing = await firestore.listCollection('departments', rawIdToken, 50);
        const existingIds = new Set(existing.map((d) => d.id));
        const missing = STARTER_DEPARTMENTS.filter((d) => !existingIds.has(d.id));

        if (missing.length > 0) {
          const writes = missing.map((dept) => ({
            update: {
              name: firestore.documentName(`departments/${dept.id}`),
              fields: toFirestoreFields({
                code: dept.code,
                name: dept.name,
                building: dept.building,
                active: dept.active,
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          }));
          await firestore.commitWrites(writes, rawIdToken);
        }

        auditLogger.record({
          action: 'ADMIN_DEPARTMENTS_SEEDED',
          actorUid: ctx.uid,
          actorRole: ctx.role,
          targetPath: 'departments',
          outcome: 'SUCCESS',
          summary: `Seeded ${missing.length} starter departments`,
        });

        res.json({ added: missing.length });
      } catch (err) {
        res.status(400).json({
          error: 'SEED_DEPARTMENTS_FAILED',
          message: sanitizeErrorForClient(err, 'ไม่สามารถนำเข้าหน่วยงานเริ่มต้นได้'),
        });
      }
    }
  );

  // 8. Admin: Seed Sample Deliveries (4 docs + events)
  apiRouter.post(
    '/admin/deliveries/seed',
    requireAdminRole,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const rawIdToken = req.rawIdToken!;
      const actorName = sanitizeText(ctx.name || 'System Admin', 100);

      try {
        const writes: Array<Record<string, unknown>> = [];
        for (const sample of STARTER_DELIVERIES) {
          const deliveryId = generateFirestoreAutoId();
          const eventId = generateFirestoreAutoId();
          writes.push(
            {
              update: {
                name: firestore.documentName(`deliveries/${deliveryId}`),
                fields: toFirestoreFields({
                  trackingNo: generateTrackingNo(),
                  itemType: sample.itemType,
                  description: sample.description,
                  urgent: sample.urgent,
                  senderUid: ctx.uid,
                  senderName: actorName,
                  originDepartment: sample.originDepartment,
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
                  title: 'นำเข้าข้อมูลตัวอย่างเริ่มต้นใน Firestore',
                  actorUid: ctx.uid,
                  actorName,
                  actorRole: 'System Admin',
                  location: sample.originDepartment,
                  remark: 'สร้างจากปุ่มเริ่มต้นข้อมูลทดสอบโดยผู้ดูแลระบบ',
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
          summary: `Seeded ${STARTER_DELIVERIES.length} sample deliveries`,
        });

        res.json({ added: STARTER_DELIVERIES.length });
      } catch (err) {
        res.status(400).json({
          error: 'SEED_DELIVERIES_FAILED',
          message: sanitizeErrorForClient(err, 'ไม่สามารถสร้างรายการทดสอบได้'),
        });
      }
    }
  );

  // 9. Admin: Read Sanitized Server Audit Logs
  apiRouter.get(
    '/admin/audit-logs',
    requireAdminRole,
    (req: AuthenticatedRequest, res: Response) => {
      const limitParam = Number(req.query.limit ?? 50);
      const safeLimit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
      res.json({ logs: auditLogger.listRecent(safeLimit) });
    }
  );

  // 10. Server-Side AI Handling Helper (Strictly Authorized Staff/Admin, Zero PII Sent)
  apiRouter.post(
    '/ai/classify-handling',
    requireStaffOrAdminRole,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = req.userContext!;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'AI_NOT_CONFIGURED',
          message: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Server Environment',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const itemType = sanitizeText(body.itemType, 40);
      const description = sanitizeText(body.description, 200);
      const urgent = body.urgent === true;

      if (!description) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'กรุณาระบุรายละเอียดสิ่งของสำหรับการจัดหมวดหมู่',
        });
        return;
      }

      try {
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            'คุณคือระบบช่วยสรุปคำแนะนำการคัดแยกพัสดุภายในมหาวิทยาลัย (ห้ามระบุข้อมูลส่วนบุคคล)',
            `ประเภท: ${itemType || 'DOCUMENT'}`,
            `เร่งด่วน: ${urgent ? 'ใช่' : 'ไม่ใช่'}`,
            `รายละเอียด: ${description}`,
            'สรุปคำแนะนำสั้น ๆ 1 ประโยคภาษาไทยสำหรับการจัดเก็บบนชั้นคัดแยก Central Hub',
          ].join('\n'),
        });

        auditLogger.record({
          action: 'AI_CLASSIFY_HANDLING',
          actorUid: ctx.uid,
          actorRole: ctx.role,
          targetPath: '/api/ai/classify-handling',
          outcome: 'SUCCESS',
          summary: 'Generated PII-free Central Hub handling note via server-side Gemini proxy',
        });

        res.json({ handlingNote: sanitizeText(response.text, 240) });
      } catch (err) {
        res.status(502).json({
          error: 'AI_UPSTREAM_ERROR',
          message: sanitizeErrorForClient(err, 'ไม่สามารถประมวลผลคำแนะนำ AI ได้ในขณะนี้'),
        });
      }
    }
  );

  // Reject any unknown private API routes as JSON 404
  apiRouter.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'ไม่พบ Private API Endpoint ที่ระบุ',
    });
  });

  app.use('/api', apiRouter);
  return app;
}

async function startServer() {
  const app = createServer();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.info(`BU Smart Delivery Closed-System Server listening on port ${PORT}`);
  });
}

void startServer();
