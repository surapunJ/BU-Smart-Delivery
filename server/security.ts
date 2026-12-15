import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_EMAIL_DOMAIN = '@bu.ac.th';
export const DEFAULT_BOOTSTRAP_ADMIN_EMAIL = 'surapun.j@bu.ac.th';
export const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export type AuthoritativeRole =
  | 'Sender'
  | 'Hub Staff'
  | 'Delivery Staff'
  | 'Recipient'
  | 'System Admin';

export type AccountStatus = 'ACTIVE' | 'PENDING';

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  authTime?: number;
}

export interface AuthoritativeUserContext {
  uid: string;
  email: string;
  name: string;
  department: string;
  role: AuthoritativeRole;
  accountStatus: AccountStatus;
  registered: boolean;
  isAdmin: boolean;
  isStaffOrAdmin: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorRole: string;
  targetPath: string;
  outcome: 'SUCCESS' | 'DENIED' | 'ERROR';
  summary: string;
}

export interface CertCacheState {
  certs: Record<string, string>;
  expiresAtMs: number;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

export function isAllowedUniversityEmail(email: string | undefined | null): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const parts = normalized.split('@');
  return parts.length === 2 && parts[0].length > 0 && parts[1] === 'bu.ac.th';
}

export function redactEmail(email: string | undefined | null): string {
  if (!email || !email.includes('@')) return '[redacted]';
  const [local, domain] = email.split('@');
  if (!local) return `[redacted]@${domain}`;
  return `${local.slice(0, 1)}***@${domain}`;
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeErrorForClient(err: unknown, fallbackMessage: string): string {
  if (err instanceof Error) {
    // Strip any email addresses, Bearer tokens, or stack traces before returning to client
    const noEmails = err.message.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]');
    const noTokens = noEmails.replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [redacted]');
    if (noTokens.includes('PERMISSION_DENIED') || noTokens.includes('permission')) {
      return 'ไม่มีสิทธิ์ดำเนินการในรายการนี้';
    }
    if (noTokens.includes('NOT_FOUND')) {
      return 'ไม่พบข้อมูลที่ร้องขอ';
    }
    if (noTokens.length > 0 && noTokens.length <= 160 && !noTokens.startsWith('{')) {
      return noTokens;
    }
  }
  return fallbackMessage;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw) as T;
}

function parseCacheMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return 5 * 60 * 1000;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return 5 * 60 * 1000;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 5 * 60 * 1000;
}

export function createCertFetcher(
  fetchImpl: typeof fetch = fetch
): () => Promise<Record<string, string>> {
  let cache: CertCacheState | null = null;

  return async () => {
    const now = Date.now();
    if (cache && now < cache.expiresAtMs) {
      return cache.certs;
    }

    const res = await fetchImpl(GOOGLE_CERTS_URL, { method: 'GET' });
    if (!res.ok) {
      throw new Error('ไม่สามารถตรวจสอบใบรับรองความปลอดภัยของ Firebase Auth ได้');
    }
    const certs = (await res.json()) as Record<string, string>;
    const maxAgeMs = parseCacheMaxAgeMs(res.headers.get('cache-control'));
    cache = {
      certs,
      expiresAtMs: now + maxAgeMs,
    };
    return certs;
  };
}

export interface VerifyTokenOptions {
  expectedProjectId: string;
  getCerts: () => Promise<Record<string, string>>;
  nowSeconds?: number;
}

export async function verifyFirebaseIdToken(
  token: string,
  options: VerifyTokenOptions
): Promise<VerifiedFirebaseToken> {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing authentication token');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
    payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  } catch {
    throw new Error('Malformed token payload');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token signature algorithm');
  }

  const certs = await options.getCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key');
  }

  const signedContent = `${headerB64}.${payloadB64}`;
  const signatureNorm = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const signatureBuf = Buffer.from(
    signatureNorm + '='.repeat((4 - (signatureNorm.length % 4)) % 4),
    'base64'
  );

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signedContent);
  verifier.end();

  if (!verifier.verify(certPem, signatureBuf)) {
    throw new Error('Invalid token signature');
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${options.expectedProjectId}`;
  const iss = String(payload.iss ?? '');
  const aud = String(payload.aud ?? '');
  const sub = String(payload.sub ?? '');
  const exp = Number(payload.exp ?? 0);
  const iat = Number(payload.iat ?? 0);
  const authTime = payload.auth_time !== undefined ? Number(payload.auth_time) : undefined;
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;

  if (iss !== expectedIssuer) {
    throw new Error('Invalid token issuer');
  }
  if (aud !== options.expectedProjectId) {
    throw new Error('Invalid token audience');
  }
  if (!isValidResourceId(sub)) {
    throw new Error('Invalid token subject');
  }
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }
  if (authTime !== undefined && (!Number.isFinite(authTime) || authTime > nowSec + 300)) {
    throw new Error('Invalid token auth_time');
  }
  if (!emailVerified || !email) {
    throw new Error('Email is not verified');
  }

  return {
    uid: sub,
    email,
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    iss,
    aud,
    exp,
    iat,
    authTime,
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(windowMs = 60_000, maxRequests = 90) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);

    // Periodic pruning to avoid unbounded memory growth
    if (this.buckets.size > 2000) {
      for (const [k, timestamps] of this.buckets.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }
}

export class AuditLogger {
  private readonly entries: AuditLogEntry[] = [];
  private readonly maxBuffer: number;
  private readonly logFilePath: string | null;

  constructor(logDir?: string, maxBuffer = 200) {
    this.maxBuffer = maxBuffer;
    if (logDir) {
      const baseDir = path.resolve(logDir);
      const resolvedFile = path.resolve(baseDir, 'audit-logs.jsonl');
      if (!resolvedFile.startsWith(baseDir + path.sep)) {
        throw new Error('Invalid audit log directory');
      }
      fs.mkdirSync(baseDir, { recursive: true });
      this.logFilePath = resolvedFile;
    } else {
      this.logFilePath = null;
    }
  }

  record(input: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      action: sanitizeText(input.action, 64),
      actorUid: sanitizeText(input.actorUid, 128),
      actorRole: sanitizeText(input.actorRole, 60),
      targetPath: sanitizeText(input.targetPath, 160),
      outcome: input.outcome,
      summary: sanitizeText(input.summary, 200).replace(
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
        '[email]'
      ),
    };

    this.entries.unshift(entry);
    if (this.entries.length > this.maxBuffer) {
      this.entries.length = this.maxBuffer;
    }

    if (this.logFilePath) {
      try {
        fs.appendFileSync(this.logFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
      } catch {
        // Keep in-memory ring buffer intact without crashing API response
      }
    }

    return entry;
  }

  listRecent(limitCount = 50): AuditLogEntry[] {
    const bounded = Math.max(1, Math.min(limitCount, this.maxBuffer));
    return this.entries.slice(0, bounded);
  }
}

// ============================================================================
// Firestore REST Helpers (Authenticated via Caller's Verified Firebase Token)
// ============================================================================

export type FirestoreRestValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { nullValue: null };

export function toFirestoreFields(
  obj: Record<string, string | boolean | number | undefined>
): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (typeof val === 'string') {
      fields[key] = { stringValue: val };
    } else if (typeof val === 'boolean') {
      fields[key] = { booleanValue: val };
    } else if (typeof val === 'number') {
      if (Number.isInteger(val)) {
        fields[key] = { integerValue: String(val) };
      } else {
        fields[key] = { doubleValue: val };
      }
    }
  }
  return fields;
}

export function fromFirestoreFields(
  fields: Record<string, Record<string, unknown>> | undefined
): Record<string, string | boolean | number> {
  const out: Record<string, string | boolean | number> = {};
  if (!fields) return out;
  for (const [key, wrapped] of Object.entries(fields)) {
    if (typeof wrapped.stringValue === 'string') out[key] = wrapped.stringValue;
    else if (typeof wrapped.booleanValue === 'boolean') out[key] = wrapped.booleanValue;
    else if (typeof wrapped.integerValue === 'string') out[key] = Number(wrapped.integerValue);
    else if (typeof wrapped.doubleValue === 'number') out[key] = wrapped.doubleValue;
    else if (typeof wrapped.timestampValue === 'string') out[key] = wrapped.timestampValue;
  }
  return out;
}

export class FirestoreRestClient {
  private readonly projectId: string;
  private readonly databaseId: string;
  private readonly baseUrl: string;
  private readonly dbPathPrefix: string;

  constructor(projectId: string, databaseId: string) {
    this.projectId = projectId;
    this.databaseId = databaseId;
    this.dbPathPrefix = `projects/${projectId}/databases/${databaseId}/documents`;
    this.baseUrl = `https://firestore.googleapis.com/v1/${this.dbPathPrefix}`;
  }

  documentName(relativePath: string): string {
    return `${this.dbPathPrefix}/${relativePath}`;
  }

  async getDocument(
    relativePath: string,
    idToken: string
  ): Promise<{ id: string; data: Record<string, string | boolean | number> } | null> {
    const res = await fetch(`${this.baseUrl}/${relativePath}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore GET error (${res.status}): ${text.slice(0, 120)}`);
    }

    const json = (await res.json()) as {
      name: string;
      fields?: Record<string, Record<string, unknown>>;
    };
    const id = json.name.split('/').pop() ?? '';
    return {
      id,
      data: fromFirestoreFields(json.fields),
    };
  }

  async listCollection(
    collectionName: string,
    idToken: string,
    pageSize = 50
  ): Promise<Array<{ id: string; data: Record<string, string | boolean | number> }>> {
    const res = await fetch(`${this.baseUrl}/${collectionName}?pageSize=${pageSize}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore LIST error (${res.status}): ${text.slice(0, 120)}`);
    }

    const json = (await res.json()) as {
      documents?: Array<{
        name: string;
        fields?: Record<string, Record<string, unknown>>;
      }>;
    };

    return (json.documents ?? []).map((doc) => ({
      id: doc.name.split('/').pop() ?? '',
      data: fromFirestoreFields(doc.fields),
    }));
  }

  async commitWrites(writes: Array<Record<string, unknown>>, idToken: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore COMMIT error (${res.status}): ${text.slice(0, 160)}`);
    }
  }
}

export async function resolveAuthoritativeUserContext(
  token: VerifiedFirebaseToken,
  rawIdToken: string,
  firestore: FirestoreRestClient,
  bootstrapAdminEmail: string
): Promise<AuthoritativeUserContext> {
  const isBootAdmin = token.email.toLowerCase() === bootstrapAdminEmail.toLowerCase();

  const [userDoc, adminGrantDoc] = await Promise.all([
    firestore.getDocument(`users/${token.uid}`, rawIdToken).catch(() => null),
    firestore.getDocument(`admins/${token.uid}`, rawIdToken).catch(() => null),
  ]);

  const hasAdminGrant = Boolean(adminGrantDoc) || isBootAdmin;

  if (!userDoc) {
    return {
      uid: token.uid,
      email: token.email,
      name: token.name || (isBootAdmin ? 'System Admin' : 'ผู้ใช้งาน'),
      department: '',
      role: hasAdminGrant ? 'System Admin' : 'Sender',
      accountStatus: hasAdminGrant ? 'ACTIVE' : 'PENDING',
      registered: false,
      isAdmin: hasAdminGrant,
      isStaffOrAdmin: hasAdminGrant,
    };
  }

  const storedRole = String(userDoc.data.role ?? 'Sender') as AuthoritativeRole;
  const storedStatus = String(userDoc.data.accountStatus ?? 'PENDING') as AccountStatus;
  const isAdmin = hasAdminGrant;
  const isStaffOrAdmin =
    isAdmin ||
    (storedStatus === 'ACTIVE' &&
      (storedRole === 'Hub Staff' ||
        storedRole === 'Delivery Staff' ||
        storedRole === 'System Admin'));

  return {
    uid: token.uid,
    email: token.email,
    name: String(userDoc.data.name ?? token.name ?? ''),
    department: String(userDoc.data.department ?? ''),
    role: storedRole,
    accountStatus: storedStatus,
    registered: true,
    isAdmin,
    isStaffOrAdmin,
  };
}
