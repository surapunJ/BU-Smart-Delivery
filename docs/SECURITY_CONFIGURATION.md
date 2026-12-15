# BU Smart Delivery — Closed System Security Configuration

**ขอบเขตเอกสาร:** มาตรฐานความปลอดภัยและสถาปัตยกรรมระบบปิด (Closed System) ของ BU Smart Delivery

---

## 1. System Architecture Separation

ระบบแยกชั้นความรับผิดชอบออกเป็น 3 ส่วนชัดเจน:

1. **Frontend Client (`/src`)**:
   - React + TypeScript + Vite SPA
   - **Zero Secrets**: ไม่มีการเก็บ `GEMINI_API_KEY`, Private Keys, Service Account Credentials หรือ Admin Secrets ใด ๆ
   - **Closed Gate (`src/components/auth/ClosedSystemGate.tsx`)**: บังคับเข้าสู่ระบบด้วยบัญชี `@bu.ac.th` ก่อนแสดงหน้า Dashboard, รายการจัดส่ง, Central Hub หรือ Admin
   - **Private API Client (`src/services/privateApiClient.ts`)**: แนบ Firebase ID Token (`Bearer`) ทุกครั้งที่เรียก `/api/*`
2. **Backend Private API (`/server.ts`, `/server/security.ts`)**:
   - Express Server พอร์ต `3000` (รวม Vite Middleware ใน Dev และ Static `dist/` ใน Production)
   - ทุก Endpoint ภายใต้ `/api/*` เป็น Private API เท่านั้น (Catch-all `/api/*` คืนค่า `404` JSON เสมอ)
   - ตรวจสอบ Token, โดเมน `@bu.ac.th`, Rate Limit, Input Validation, DB-Verified RBAC และ Audit Log
3. **Database Layer (Cloud Firestore + `/firestore.rules`)**:
   - คงโครงสร้าง Firebase และ `firestore.rules` เดิมไว้อย่างครบถ้วน (Default Deny, Owner/Recipient Isolation, Atomic Event Creation)
   - Backend เชื่อมต่อ Firestore REST API โดยส่งต่อ Verified ID Token ของผู้เรียกเพื่อให้ทั้ง Backend RBAC และ `firestore.rules` บังคับสิทธิ์สอดคล้องกัน

---

## 2. Authentication & Domain Enforcement

- **Firebase Authentication (Google OAuth)**:
  - Frontend กำหนด `googleProvider.setCustomParameters({ prompt: 'select_account', hd: 'bu.ac.th' })` เพื่อช่วยจำกัด Workspace Domain
  - เมื่อเข้าสู่ระบบหรือรีเฟรชหน้าเว็บ `App.tsx` จะตรวจสอบ `isUniversityEmail(user.email)` ทันที หากไม่ใช่ `@bu.ac.th` ระบบจะสั่ง `signOut(auth)` อัตโนมัติและปฏิเสธการเข้าถึง
- **Backend Cryptographic Token Verification (`verifyFirebaseIdToken`)**:
  - ตรวจสอบ JWT Header ต้องเป็น `alg: "RS256"` และมี `kid` ที่ตรงกับ Public X.509 Certificate ของ Google (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com` พร้อม Cache ตาม `Cache-Control`)
  - ตรวจสอบลายเซ็นด้วย `node:crypto` (`RSA-SHA256`)
  - ตรวจสอบ Claims: `iss`, `aud` (ตรงกับ Project ID), `sub` (Valid Resource ID), `exp > now`, `iat <= now + 300`, `auth_time`, และ `email_verified === true`
  - ตรวจสอบอีเมลด้วย `isAllowedUniversityEmail()` ยอมรับเฉพาะโดเมน `@bu.ac.th` เท่านั้น

---

## 3. Authorization & Server-Verified RBAC

- **Never Trust Frontend Role Claims**: Backend ไม่รับ `role`, `isAdmin` หรือ `accountStatus` จาก Request Body ของผู้ใช้งาน
- **Authoritative Context Resolution (`resolveAuthoritativeUserContext`)**:
  - Backend ดึงเอกสาร `/users/{uid}` และ `/admins/{uid}` จาก Firestore ทุกคำขอ เพื่อคำนวณ `role`, `accountStatus`, `isAdmin` และ `isStaffOrAdmin`
- **Least-Privilege Onboarding**:
  - การลงทะเบียนใหม่ผ่าน `POST /api/users/register` ฝั่ง Server บังคับกำหนด `role = "Sender"` และ `accountStatus = "PENDING"` (ยกเว้น Bootstrap Admin `surapun.j@bu.ac.th`)
- **Action-Level RBAC**:
  - เส้นทาง `/api/admin/*` ถูกป้องกันด้วย `requireAdminRole`
  - เส้นทาง `/api/ai/*` ถูกป้องกันด้วย `requireStaffOrAdminRole` (`ACTIVE Hub Staff`, `ACTIVE Delivery Staff`, หรือ `System Admin`)
  - การเปลี่ยนสถานะใน `PATCH /api/deliveries/:deliveryId/status` ตรวจสิทธิ์ตามสถานะปัจจุบันของเอกสารใน Firestore ก่อน Commit

---

## 4. Data Security, Input Validation & PII Protection

- **Input Sanitization & Validation**:
  - ฟังก์ชัน `sanitizeText()` ตัดอักขระควบคุม (`\u0000-\u001F`, `\u007F`) และจำกัดความยาวทุกฟิลด์ให้สอดคล้องกับ `firestore.rules`
  - ฟังก์ชัน `isValidResourceId()` ป้องกัน Path Traversal ในพารามิเตอร์ `:deliveryId` และ `:targetUid` (`^[a-zA-Z0-9_-]{1,128}$`)
  - `express.json({ limit: '64kb' })` จำกัดขนาด Payload ป้องกันการส่งข้อมูลขนาดใหญ่ผิดปกติ
- **Zero PII in Error Messages & Console Logs**:
  - Backend (`sanitizeErrorForClient`) กรองอีเมล (`[email]`) และ Bearer Token (`Bearer [redacted]`) ออกจากข้อความ Error ก่อนส่งกลับ Client
  - Frontend (`src/firebase.ts` -> `handleFirestoreError`) และ `ErrorBoundary.tsx` ไม่บันทึกอีเมล, UID, Provider Info หรือ Stack Detail ลง Browser Console
  - `AuditLogger` แทนที่อีเมลใน `summary` ด้วย `[email]` ก่อนบันทึก

---

## 5. Transport, Security Headers & Rate Limiting

- **HTTPS & Security Headers**:
  - Production บังคับ `x-forwarded-proto === https` (คืนค่า `403 HTTPS_REQUIRED` หากไม่เป็น HTTPS)
  - ปิด `x-powered-by` เพื่อลดการเปิดเผยข้อมูล Framework
  - ตั้งค่า `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` และ `Cache-Control: no-store` บน `/api/*`
- **Rate Limiting (`SlidingWindowRateLimiter`)**:
  - จำกัด `90 requests / 60 seconds` ทั้งตาม Client IP (`trust proxy = 1`) และตาม `uid` หลังยืนยันตัวตน

---

## 6. AI API Security

- การเรียก Gemini API (`@google/genai`) ดำเนินการเฉพาะฝั่ง Backend ที่ `POST /api/ai/classify-handling`
- อ่านกุญแจจาก `process.env.GEMINI_API_KEY` ฝั่ง Server เท่านั้น (หากไม่ได้ตั้งค่าคืน `503 AI_NOT_CONFIGURED`)
- จำกัดสิทธิ์เฉพาะ `Hub Staff (ACTIVE)`, `Delivery Staff (ACTIVE)` และ `System Admin`
- ส่งเฉพาะประเภทสิ่งของ สถานะเร่งด่วน และคำอธิบายพัสดุสั้น ๆ โดย**ไม่ส่งชื่อผู้ส่ง ชื่อผู้รับ อีเมล หรือ UID** ไปยัง AI

---

## 7. Audit Logging & Secrets Configuration

- **Audit Trail (`AuditLogger`)**:
  - บันทึกเหตุการณ์สำคัญ (`SESSION_VERIFIED`, `AUTH_DOMAIN_REJECTED`, `AUTHZ_DENIED`, `RATE_LIMIT_EXCEEDED`, `USER_REGISTERED`, `DELIVERY_CREATED`, `DELIVERY_STATUS_UPDATED`, `ADMIN_*`, `AI_CLASSIFY_HANDLING`)
  - เก็บ Ring Buffer ล่าสุด `200` รายการและบันทึกลง `.data/audit-logs.jsonl` (ตรวจ Confined Path ภายใน `.data/` และเพิ่ม `.data/` ใน `.gitignore`)
  - `System Admin` สามารถตรวจสอบรายการล่าสุดได้ผ่านแท็บ `Audit Log` ในหน้า Admin (`GET /api/admin/audit-logs`)
- **Environment Variables (`.env.example`)**:
  - `GEMINI_API_KEY`: Secret ฝั่ง Server สำหรับ AI Proxy
  - `APP_URL`: URL ของระบบ
  - `BOOTSTRAP_ADMIN_EMAIL`: อีเมลผู้ดูแลระบบเริ่มต้น (ค่าเริ่มต้น `surapun.j@bu.ac.th`)
  - ห้าม Commit ไฟล์ `.env` หรือไฟล์ Credential ใด ๆ เข้าสู่ Git Repository

---

## 8. Pre-Production Security Checklist

- [x] ทุก Endpoint ภายใต้ `/api/*` ผ่าน `requireClosedSystemAuth` แบบ Fail-Closed
- [x] จำกัดสิทธิ์เฉพาะบัญชี `@bu.ac.th` ทั้ง Frontend Sign-In และ Backend Token Verification
- [x] ตรวจสอบ RS256 Signature, `iss`, `aud`, `exp`, `email_verified` บน Backend
- [x] อ่านบทบาทและสถานะบัญชีจริงจาก Firestore ทุกคำขอ (ไม่เชื่อ Role จาก Frontend)
- [x] ไม่มี API Key หรือ Secret ใน Frontend bundle และไม่มี PII ใน Error/Console Log
- [x] คง `firestore.rules` เดิมไว้ครบถ้วนและสอดคล้องกับการเขียนผ่าน Backend REST
- [x] ทดสอบ Unit Test ด้าน Security (`npm test`), TypeScript Check (`npm run lint`) และ Production Build (`npm run build`) ผ่านทั้งหมด
