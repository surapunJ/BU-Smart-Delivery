import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  AuditLogger,
  fromFirestoreFields,
  isAllowedUniversityEmail,
  isValidResourceId,
  redactEmail,
  sanitizeErrorForClient,
  SlidingWindowRateLimiter,
  toFirestoreFields,
  verifyFirebaseIdToken,
} from './security.ts';

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signTestJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: string
): string {
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${signingInput}.${toBase64Url(signature)}`;
}

test('isAllowedUniversityEmail enforces strict @bu.ac.th closed system domain', () => {
  assert.equal(isAllowedUniversityEmail('surapun.j@bu.ac.th'), true);
  assert.equal(isAllowedUniversityEmail('  Student.Name@BU.AC.TH  '), true);
  assert.equal(isAllowedUniversityEmail('external@gmail.com'), false);
  assert.equal(isAllowedUniversityEmail('user@fakebu.ac.th'), false);
  assert.equal(isAllowedUniversityEmail('user@sub.bu.ac.th'), false);
  assert.equal(isAllowedUniversityEmail('a@b@bu.ac.th'), false);
  assert.equal(isAllowedUniversityEmail('@bu.ac.th'), false);
  assert.equal(isAllowedUniversityEmail(''), false);
  assert.equal(isAllowedUniversityEmail(null), false);
});

test('isValidResourceId accepts Firestore-safe IDs and rejects traversal characters', () => {
  assert.equal(isValidResourceId('user_123-ABC'), true);
  assert.equal(isValidResourceId('../admins/uid'), false);
  assert.equal(isValidResourceId('uid with space'), false);
  assert.equal(isValidResourceId(''), false);
});

test('redactEmail and sanitizeErrorForClient never expose PII or Bearer tokens', () => {
  assert.equal(redactEmail('surapun.j@bu.ac.th'), 's***@bu.ac.th');
  assert.equal(redactEmail('invalid'), '[redacted]');

  const leakedErr = new Error(
    'Failed call for surapun.j@bu.ac.th with Bearer eyJhbGciOiJSUzI1NiJ9.abc.def'
  );
  const safe = sanitizeErrorForClient(leakedErr, 'Fallback');
  assert.equal(safe.includes('surapun.j@bu.ac.th'), false);
  assert.equal(safe.includes('eyJhbGciOiJSUzI1NiJ9'), false);
  assert.equal(safe.includes('[email]'), true);
  assert.equal(safe.includes('Bearer [redacted]'), true);

  assert.equal(
    sanitizeErrorForClient(new Error('PERMISSION_DENIED on users/123'), 'Fallback'),
    'ไม่มีสิทธิ์ดำเนินการในรายการนี้'
  );
  assert.equal(
    sanitizeErrorForClient(new Error('NOT_FOUND document missing'), 'Fallback'),
    'ไม่พบข้อมูลที่ร้องขอ'
  );
});

test('SlidingWindowRateLimiter blocks bursts above threshold and recovers after window', () => {
  const limiter = new SlidingWindowRateLimiter(10_000, 3);
  const t0 = 1_700_000_000_000;

  assert.equal(limiter.check('ip:1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('ip:1.2.3.4', t0 + 100).allowed, true);
  const third = limiter.check('ip:1.2.3.4', t0 + 200);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);

  const blocked = limiter.check('ip:1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const recovered = limiter.check('ip:1.2.3.4', t0 + 10_001);
  assert.equal(recovered.allowed, true);
});

test('AuditLogger redacts emails, bounds ring buffer, and writes JSONL safely', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bu-audit-test-'));
  try {
    const logger = new AuditLogger(tmpDir, 2);
    logger.record({
      action: 'AUTH_TEST',
      actorUid: 'uid-1',
      actorRole: 'Sender',
      targetPath: '/api/session',
      outcome: 'SUCCESS',
      summary: 'Checked user surapun.j@bu.ac.th',
    });
    logger.record({
      action: 'AUTH_TEST_2',
      actorUid: 'uid-2',
      actorRole: 'Hub Staff',
      targetPath: '/api/deliveries',
      outcome: 'SUCCESS',
      summary: 'Second event',
    });
    logger.record({
      action: 'AUTH_TEST_3',
      actorUid: 'uid-3',
      actorRole: 'System Admin',
      targetPath: '/api/admin/users',
      outcome: 'DENIED',
      summary: 'Third event',
    });

    const recent = logger.listRecent(10);
    assert.equal(recent.length, 2);
    assert.equal(recent[0].action, 'AUTH_TEST_3');

    const logFile = path.join(tmpDir, 'audit-logs.jsonl');
    const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n');
    assert.equal(lines.length, 3);
    const firstLogged = JSON.parse(lines[0]) as { summary: string };
    assert.equal(firstLogged.summary, 'Checked user [email]');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('toFirestoreFields and fromFirestoreFields convert primitive values consistently', () => {
  const encoded = toFirestoreFields({
    trackingNo: 'BU-ABC-1234',
    urgent: true,
    count: 5,
    weight: 1.5,
    optional: undefined,
  });
  assert.deepEqual(encoded, {
    trackingNo: { stringValue: 'BU-ABC-1234' },
    urgent: { booleanValue: true },
    count: { integerValue: '5' },
    weight: { doubleValue: 1.5 },
  });

  const decoded = fromFirestoreFields(
    encoded as unknown as Record<string, Record<string, unknown>>
  );
  assert.deepEqual(decoded, {
    trackingNo: 'BU-ABC-1234',
    urgent: true,
    count: 5,
    weight: 1.5,
  });
});

test('verifyFirebaseIdToken validates RS256 signature and strict claims', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const projectId = 'gen-lang-client-test';
  const nowSec = 1_750_000_000;
  const kid = 'test-key-1';
  const getCerts = async () => ({ [kid]: publicKey });

  const validToken = signTestJwt(
    { alg: 'RS256', kid, typ: 'JWT' },
    {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'bu_user_001',
      email: 'surapun.j@bu.ac.th',
      email_verified: true,
      name: 'Surapun',
      iat: nowSec - 60,
      exp: nowSec + 3600,
      auth_time: nowSec - 60,
    },
    privateKey
  );

  const verified = await verifyFirebaseIdToken(validToken, {
    expectedProjectId: projectId,
    getCerts,
    nowSeconds: nowSec,
  });
  assert.equal(verified.uid, 'bu_user_001');
  assert.equal(verified.email, 'surapun.j@bu.ac.th');
  assert.equal(verified.emailVerified, true);

  // Reject expired token
  const expiredToken = signTestJwt(
    { alg: 'RS256', kid },
    {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'bu_user_001',
      email: 'surapun.j@bu.ac.th',
      email_verified: true,
      iat: nowSec - 7200,
      exp: nowSec - 10,
    },
    privateKey
  );
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(expiredToken, {
        expectedProjectId: projectId,
        getCerts,
        nowSeconds: nowSec,
      }),
    /Token expired/
  );

  // Reject wrong audience
  const wrongAudToken = signTestJwt(
    { alg: 'RS256', kid },
    {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: 'other-project',
      sub: 'bu_user_001',
      email: 'surapun.j@bu.ac.th',
      email_verified: true,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    },
    privateKey
  );
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(wrongAudToken, {
        expectedProjectId: projectId,
        getCerts,
        nowSeconds: nowSec,
      }),
    /Invalid token audience/
  );

  // Reject unverified email
  const unverifiedEmailToken = signTestJwt(
    { alg: 'RS256', kid },
    {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'bu_user_001',
      email: 'surapun.j@bu.ac.th',
      email_verified: false,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    },
    privateKey
  );
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(unverifiedEmailToken, {
        expectedProjectId: projectId,
        getCerts,
        nowSeconds: nowSec,
      }),
    /Email is not verified/
  );

  // Reject algorithm downgrade
  const hs256Token = `${toBase64Url('{"alg":"HS256","kid":"test-key-1"}')}.${toBase64Url(
    '{"sub":"bu_user_001"}'
  )}.sig`;
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(hs256Token, {
        expectedProjectId: projectId,
        getCerts,
        nowSeconds: nowSec,
      }),
    /Unsupported token signature algorithm/
  );
});
