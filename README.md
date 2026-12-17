# BU Smart Delivery — Modules 1–8

ระบบจัดการรับ-ส่งเอกสารและสิ่งของภายในมหาวิทยาลัยผ่าน Central Hub พัฒนาด้วย React + Firebase Authentication/Firestore และ Google Apps Script Private API สำหรับการทำงานที่ต้องใช้สิทธิ์ฝั่ง Server

## ภาพรวม Module

ดูรายละเอียดไฟล์และขอบเขตแต่ละ Module ได้ที่ [`docs/MODULES.md`](docs/MODULES.md)

- Module 1: Foundation & UI — Dashboard, รายการจัดส่ง, Tracking, Central Hub, Admin
- Module 2: Authentication & Registration — Google Sign-In, จำกัด `@bu.ac.th`, ค้นทะเบียนบุคลากร และส่งคำขอรออนุมัติ
- Module 3: Database & Security — Firestore, server-side token verification, role checks, audit events
- Module 4: Delivery Management — สร้างรายการ, Tracking Number, QR Code, ค้นหา/ติดตาม
- Module 5: Central Hub Operations — รับเข้า, คัดแยก, พร้อมนำส่ง, นำส่ง, ส่งไม่สำเร็จ/ส่งคืน
- Module 6: Recipient & Proof of Delivery — ยืนยันอีเมลผู้รับและลายเซ็น เก็บไฟล์ใน Drive แบบ Private
- Module 7: Notification & Reports — LINE proxy, รายงานตามช่วงวันที่, CSV export
- Module 8: Admin & QA — อนุมัติผู้ใช้, กำหนดบทบาท, จัดการหน่วยงาน, ตั้งค่าระบบ, maintenance mode

## Frontend setup

ต้องใช้ Node.js 20.19+ หรือ 22.12+ และ npm

```bash
cp .env.example .env.local
# กรอก Firebase public web configuration และ Apps Script URL
npm install
npm run dev
```

ตรวจสอบคุณภาพ:

```bash
npm test
npm run lint
npm run build
```

## Firebase configuration

ชุด Source นี้จะไม่เชื่อมต่อ Firebase หากยังไม่ได้กำหนดค่า `VITE_FIREBASE_*` จึงไม่เผลอเชื่อมไปยัง Google AI Studio-generated project ที่ติดมากับไฟล์ต้นทาง

ให้ตั้งค่าใน `.env.local` หรือ Netlify Environment Variables จาก Firebase project ที่มหาวิทยาลัยอนุมัติ:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIRESTORE_DATABASE_ID`
- `VITE_APPS_SCRIPT_API_URL`
- `VITE_BOOTSTRAP_ADMIN_EMAIL`

Firebase Web API Key เป็นค่าที่ปรากฏใน web client ได้ แต่ต้องจำกัดการใช้งานตาม project policy; ห้ามใส่ Service Account JSON หรือ Secret ใน Frontend

## Apps Script Backend deployment

ไฟล์ทั้งหมดอยู่ใน `backend/apps-script/`:

1. สร้าง Google Apps Script project
2. คัดลอกไฟล์ `.gs` ทุกไฟล์ และ `appsscript.json` เข้าโปรเจกต์
3. ตั้ง Script Properties ตาม `SECURITY_REVIEW_REQUIRED.md`
4. เปิด Firestore API และให้ Script owner เข้าถึง Firestore project ที่ถูกต้อง
5. ทดสอบ `doGet()` และ API ด้วยบัญชี BU ที่ได้รับอนุญาต
6. Deploy เป็น Web App (Execute as owner); endpoint URL ต้องตั้งใน `VITE_APPS_SCRIPT_API_URL`
7. ทดสอบ CORS จาก Netlify Preview/Production ก่อนเปิดให้ผู้ใช้จริง

API endpoint สามารถถูกเรียกถึงจากอินเทอร์เน็ต แต่ทุก action ตรวจ Firebase ID Token, domain, account status และ role ฝั่ง Backend เสมอ จึงเป็น authenticated API ไม่ใช่ Private Network/VPN

## Firestore rules

- `firestore.rules` ต้นฉบับไม่ได้ถูกแก้ไข
- `firestore.rules.proposed` เป็นไฟล์เสนอแก้ไขเพื่อทบทวนเท่านั้น ห้าม Deploy โดยไม่ผ่านการอนุมัติและ Firebase Emulator tests
- อ่าน `SECURITY_REVIEW_REQUIRED.md` ก่อนเชื่อมระบบ Production เนื่องจากกฎเดิมยังไม่บังคับโดเมน BU และยังเปิดช่องให้ client เปลี่ยนสถานะเป็น DELIVERED ได้

## Integrations

- Google Sheets: Script Properties `STAFF_SPREADSHEET_ID`, `STAFF_SHEET_NAME`; API ค้นหาบุคลากรด้วยอีเมลที่ตรงกับบัญชีที่ล็อกอินเท่านั้น
- Google Drive: `PRIVATE_DRIVE_FOLDER_ID`; ไฟล์ PDF/PNG/JPEG สูงสุด 8 MB เก็บเป็น Private
- LINE Messaging API: `LINE_CHANNEL_ACCESS_TOKEN`; ผู้ดูแลสามารถบันทึก LINE User ID ใน `userIntegrations/{uid}` ได้ แต่ต้องตรวจสอบตัวตน LINE ก่อนผูกบัญชี
- Gemini/AI API: ไม่ได้เรียกใช้งานในชุดนี้ และไม่มี API key ใน Frontend

## ข้อจำกัดและสถานะ

Source นี้เป็นชุดพัฒนา Modules 1–8 แต่ยังไม่ใช่ระบบ Production ที่ผ่านการรับรอง ความพร้อมขึ้นกับการตั้งค่า BU Firebase/Apps Script/Sheets/Drive/LINE จริง การทดสอบ CORS และ Security Rules Emulator รวมถึงการอนุมัตินโยบาย PDPA และข้อกำหนดด้านความปลอดภัย
