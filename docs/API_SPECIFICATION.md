# BU Smart Delivery — Private API Specification

**สถานะ:** Closed System (Private API Only — No Public Endpoints)  
**Base URL:** `/api` (Served over HTTPS by Express `server.ts` on Port `3000`)

---

## 1. Security & Access Requirements

API ทุกตัวภายใต้ `/api/*` เป็น **Private API** และปฏิเสธการเข้าถึงแบบ Fail-Closed โดยต้องผ่านการตรวจสอบครบทุกขั้นตอนก่อนถึงตัวจัดการ Route:

1. **HTTPS Enforcement (`NODE_ENV=production`)**: ตรวจสอบ `x-forwarded-proto === https` และส่งกลับ `403 HTTPS_REQUIRED` หากเชื่อมต่อไม่ปลอดภัย
2. **Sliding-Window Rate Limiting**: จำกัดอัตราการเรียกใช้งานสูงสุด `90 requests / 60 seconds` ทั้งระดับ IP และระดับ `uid` (เกินกำหนดคืนค่า `429 RATE_LIMIT_EXCEEDED` พร้อม Header `Retry-After`)
3. **Firebase ID Token Verification**: ต้องแนบ Header:
   ```http
   Authorization: Bearer <Firebase_ID_Token>
   ```
   Backend ตรวจสอบลายเซ็น `RS256` กับ Google Public X.509 Certificates พร้อมตรวจ `iss`, `aud`, `sub`, `exp`, `iat`, `auth_time` และ `email_verified === true`
4. **University Domain Restriction (`@bu.ac.th`)**: อนุญาตเฉพาะบัญชีอีเมลโดเมน `@bu.ac.th` เท่านั้น (บัญชีภายนอกได้รับ `403 DOMAIN_FORBIDDEN`)
5. **Authoritative Database RBAC**: Backend อ่านบทบาทและสถานะจริงจาก Firestore (`/users/{uid}` และ `/admins/{uid}`) ทุกคำขอ **ห้ามเชื่อ** role หรือสิทธิ์ที่ส่งมาจาก Frontend
6. **Zero PII Leakage**: ข้อความ Error และ Server Audit Log จะถูกกรองอีเมล โทเค็น และ Stack Trace ออกทั้งหมด

### Standard Response Headers
- `Cache-Control: no-store`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-RateLimit-Remaining: <number>`

### Standard Error Schema
```json
{
  "error": "ERROR_CODE",
  "message": "คำอธิบายข้อผิดพลาดที่ปลอดภัยต่อการแสดงผล (ไม่มีข้อมูลส่วนบุคคล)"
}
```

| HTTP Status | Error Code | ความหมาย |
|---|---|---|
| `400` | `VALIDATION_ERROR` / `INVALID_ID` | ข้อมูลนำเข้าไม่ผ่านการตรวจสอบ |
| `401` | `UNAUTHORIZED` / `INVALID_TOKEN` | ไม่พบโทเค็นหรือโทเค็นไม่ถูกต้อง/หมดอายุ |
| `403` | `DOMAIN_FORBIDDEN` / `FORBIDDEN` / `HTTPS_REQUIRED` | อีเมลไม่ใช่ `@bu.ac.th` ไม่มีสิทธิ์ตาม RBAC หรือไม่ได้ใช้ HTTPS |
| `404` | `NOT_FOUND` | ไม่พบทรัพยากรหรือ Endpoint |
| `429` | `RATE_LIMIT_EXCEEDED` | เรียกใช้งานถี่เกินกำหนด |
| `502` | `AI_UPSTREAM_ERROR` | การประมวลผล AI ฝั่ง Server ขัดข้อง |
| `503` | `AI_NOT_CONFIGURED` | ยังไม่ได้ตั้งค่า `GEMINI_API_KEY` ฝั่ง Server |

---

## 2. Private API Endpoints

### 2.1 Session & Identity

#### `GET /api/session`
ยืนยันเซสชัน โทเค็น โดเมน `@bu.ac.th` และคืนค่าสิทธิ์ที่ตรวจสอบจากฐานข้อมูล
- **Allowed Roles:** ผู้ใช้ `@bu.ac.th` ที่ผ่านการยืนยันตัวตนทุกคน
- **Response `200 OK`:**
  ```json
  {
    "uid": "firebase-uid",
    "name": "ชื่อผู้ใช้งาน",
    "department": "หน่วยงาน",
    "role": "Sender | Hub Staff | Delivery Staff | Recipient | System Admin",
    "accountStatus": "ACTIVE | PENDING",
    "registered": true,
    "isAdmin": false,
    "isStaffOrAdmin": false,
    "allowedDomain": "@bu.ac.th"
  }
  ```
- **Audit Action:** `SESSION_VERIFIED`

#### `POST /api/users/register`
ลงทะเบียนโปรไฟล์ผู้ใช้งานใหม่เข้าสู่ระบบ โดย Backend บังคับค่าเริ่มต้นแบบ Least Privilege (`role: "Sender"`, `accountStatus: "PENDING"`) ยกเว้นบัญชี Bootstrap Admin ที่จะได้ `System Admin / ACTIVE`
- **Allowed Roles:** ผู้ใช้ `@bu.ac.th` ที่ยังไม่มีโปรไฟล์ในระบบ
- **Request Body:**
  ```json
  {
    "name": "ชื่อ-นามสกุล (1-100 ตัวอักษร)",
    "department": "ชื่อหน่วยงาน (1-120 ตัวอักษร)",
    "pdpaAccepted": true
  }
  ```
- **Response `201 Created`:** ข้อมูลโปรไฟล์ที่ถูกบันทึก
- **Audit Action:** `USER_REGISTERED`

---

### 2.2 Delivery Management

#### `POST /api/deliveries`
สร้างรายการจัดส่งใหม่พร้อมบันทึกประวัติสถานะเริ่มต้น (`PENDING_DROP_OFF`) แบบ Atomic Commit โดย Backend กำหนด `senderUid = ctx.uid`, `status = 'PENDING_DROP_OFF'` และสร้าง `trackingNo` ฝั่ง Server
- **Allowed Roles:** ผู้ใช้ `@bu.ac.th` ที่ผ่านการยืนยันตัวตน
- **Request Body:**
  ```json
  {
    "itemType": "DOCUMENT | PARCEL | EQUIPMENT",
    "description": "รายละเอียดสิ่งของ (4-300 ตัวอักษร)",
    "senderName": "ชื่อผู้ส่ง (ไม่เกิน 100 ตัวอักษร)",
    "originDepartment": "หน่วยงานต้นทาง (1-120 ตัวอักษร)",
    "recipientName": "ชื่อผู้รับ (1-100 ตัวอักษร)",
    "recipientEmail": "อีเมลผู้รับ (Optional, ไม่เกิน 150 ตัวอักษร)",
    "destinationDepartment": "หน่วยงานปลายทาง (ต้องต่างจากต้นทาง)",
    "urgent": false,
    "note": "หมายเหตุ (Optional, ไม่เกิน 300 ตัวอักษร)"
  }
  ```
- **Response `201 Created`:**
  ```json
  {
    "deliveryId": "generated-doc-id",
    "trackingNo": "BU-XYZ-1234"
  }
  ```
- **Audit Action:** `DELIVERY_CREATED`

#### `PATCH /api/deliveries/:deliveryId/status`
อัปเดตสถานะรายการจัดส่งและเพิ่มเหตุการณ์ใน Subcollection `events` แบบ Atomic พร้อมตรวจ RBAC ฝั่ง Server:
- `System Admin`: อัปเดตสถานะได้ทุกรายการ
- `Hub Staff` / `Delivery Staff` ที่สถานะบัญชี `ACTIVE`: อัปเดตได้เฉพาะรายการที่ยังไม่ปิดงาน (`DELIVERED`, `RETURNED`, `CANCELLED`) และกำหนด `assignedCourier` อัตโนมัติเมื่อเปลี่ยนเป็น `OUT_FOR_DELIVERY`
- `Sender` เจ้าของรายการ: ยกเลิก (`CANCELLED`) ได้เฉพาะขณะสถานะเป็น `PENDING_DROP_OFF` เท่านั้น
- **Request Body:**
  ```json
  {
    "nextState": "PENDING_DROP_OFF | RECEIVED_AT_HUB | SORTING | READY_FOR_DELIVERY | OUT_FOR_DELIVERY | DELIVERED | DELIVERY_FAILED | RETURNED | CANCELLED",
    "remark": "หมายเหตุการดำเนินการ (Optional, ไม่เกิน 300 ตัวอักษร)"
  }
  ```
- **Response `200 OK`:** `{ "ok": true, "status": "<nextState>" }`
- **Audit Action:** `DELIVERY_STATUS_UPDATED` (หรือ `AUTHZ_DENIED` เมื่อไม่มีสิทธิ์)

---

### 2.3 System Admin Endpoints

ทุก Route ภายใต้ `/api/admin/*` บังคับผ่าน Middleware `requireAdminRole` (ปฏิเสธด้วย `403 FORBIDDEN` และบันทึก `AUTHZ_DENIED` ทันทีหากไม่ใช่ Admin)

#### `GET /api/admin/users`
ดึงรายชื่อผู้ใช้งานที่ลงทะเบียนทั้งหมด (สูงสุด 50 รายการ)
- **Allowed Roles:** `System Admin` Only
- **Response `200 OK`:** `{ "users": [...] }`
- **Audit Action:** `ADMIN_USERS_LISTED`

#### `PATCH /api/admin/users/:targetUid`
อนุมัติบัญชี (`ACTIVE`/`PENDING`) และกำหนดบทบาท (`Sender`, `Hub Staff`, `Delivery Staff`, `Recipient`, `System Admin`)
- **Allowed Roles:** `System Admin` Only
- **Request Body:**
  ```json
  {
    "role": "Sender | Hub Staff | Delivery Staff | Recipient | System Admin",
    "accountStatus": "ACTIVE | PENDING"
  }
  ```
- **Response `200 OK`:** `{ "ok": true, "uid": "<targetUid>", "role": "...", "accountStatus": "..." }`
- **Audit Action:** `ADMIN_USER_ROLE_UPDATED`

#### `POST /api/admin/departments/seed`
นำเข้าข้อมูลหน่วยงานเริ่มต้นแบบ Idempotent
- **Allowed Roles:** `System Admin` Only
- **Response `200 OK`:** `{ "added": <count> }`
- **Audit Action:** `ADMIN_DEPARTMENTS_SEEDED`

#### `POST /api/admin/deliveries/seed`
สร้างรายการจัดส่งตัวอย่าง 4 รายการพร้อม Event เริ่มต้นใน Firestore
- **Allowed Roles:** `System Admin` Only
- **Response `200 OK`:** `{ "added": 4 }`
- **Audit Action:** `ADMIN_SAMPLE_DELIVERIES_SEEDED`

#### `GET /api/admin/audit-logs?limit=50`
อ่านบันทึก Audit Log ที่ผ่านการกรอง PII แล้วจากฝั่ง Server (`limit` ระหว่าง `1-100`)
- **Allowed Roles:** `System Admin` Only
- **Response `200 OK`:** `{ "logs": [...] }`

---

### 2.4 Server-Side AI Proxy

#### `POST /api/ai/classify-handling`
เรียกใช้ `@google/genai` (`gemini-2.5-flash`) ผ่าน Backend เพื่อสรุปคำแนะนำการคัดแยกบนชั้น Hub โดยใช้ `process.env.GEMINI_API_KEY` ฝั่ง Server เท่านั้น และไม่ส่งข้อมูลส่วนบุคคลใด ๆ ออกไปยัง AI
- **Allowed Roles:** `Hub Staff (ACTIVE)`, `Delivery Staff (ACTIVE)`, `System Admin`
- **Request Body:**
  ```json
  {
    "itemType": "DOCUMENT | PARCEL | EQUIPMENT",
    "description": "คำอธิบายสิ่งของ (ไม่เกิน 200 ตัวอักษร)",
    "urgent": false
  }
  ```
- **Response `200 OK`:** `{ "handlingNote": "คำแนะนำการคัดแยก 1 ประโยค" }`
- **Audit Action:** `AI_CLASSIFY_HANDLING`

### 2.5 Unified Modules 1–8 Private RPC (`POST /api/rpc`)

สำหรับคำสั่งของ Modules 1–8 ทั้งหมด (ตาม [`docs/API_REFERENCE.md`](API_REFERENCE.md)) Frontend จะเรียกผ่าน `POST /api/rpc` พร้อม Header `Authorization: Bearer <Firebase_ID_Token>` (หากไม่ได้กำหนด `VITE_APPS_SCRIPT_API_URL`) โดยจำกัดขนาด JSON สูงสุด `12mb` หลังผ่านการตรวจสอบสิทธิ์แล้วเท่านั้น:

- Actions ที่รองรับ: `auth.me`, `staff.lookup`, `registration.submit`, `deliveries.create`, `deliveries.transition`, `deliveries.assign`, `hub.couriers.list`, `deliveries.proofOfDelivery`, `deliveries.proof.get`, `deliveries.attachment.upload`, `admin.users.list`, `admin.users.update`, `admin.users.linkLine`, `admin.departments.list`, `admin.departments.upsert`, `admin.settings.get`, `admin.settings.update`, `admin.seedSamples`, `admin.auditLogs`, `reports.summary`, `notifications.send`
- ไฟล์หลักฐานลายเซ็นและไฟล์แนบจัดเก็บไว้ใน `.data/private-files/` (Path-confined, ไม่เปิดเป็น Public URL) และเรียกดูได้เฉพาะผู้มีสิทธิ์ในรายการนั้นเท่านั้น

---

## 3. Role-Based Access Control (RBAC) Matrix

| Endpoint | Unauthenticated / External Email | Sender / Recipient | Hub / Delivery Staff (`ACTIVE`) | System Admin |
|---|---|---|---|---|
| `GET /api/session` | `401` / `403` | Allow | Allow | Allow |
| `POST /api/users/register` | `401` / `403` | Allow (`PENDING` only) | Allow | Allow |
| `POST /api/deliveries` | `401` / `403` | Allow (Own UID) | Allow (Own UID) | Allow (Own UID) |
| `PATCH /api/deliveries/:id/status` | `401` / `403` | Cancel `PENDING_DROP_OFF` only | Update non-terminal status | Allow all |
| `GET/PATCH /api/admin/*` | `401` / `403` | `403 FORBIDDEN` | `403 FORBIDDEN` | Allow |
| `POST /api/ai/classify-handling` | `401` / `403` | `403 FORBIDDEN` | Allow | Allow |
