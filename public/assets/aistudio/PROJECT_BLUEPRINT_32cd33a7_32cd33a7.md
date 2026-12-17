# BU Smart Delivery — Project Blueprint

**เอกสาร:** PROJECT_BLUEPRINT.md  
**เวอร์ชัน:** 1.0 (Draft for Module 1)  
**สถานะ:** Designed — ยังไม่ได้เริ่มพัฒนาและยังไม่ได้ทดสอบ  
**วันที่จัดทำ:** 15 ธันวาคม 2569

---

## 1. Project Goal

พัฒนาเว็บแอปพลิเคชัน **BU Smart Delivery** สำหรับบริหารจัดการการรับ-ส่งเอกสาร สิ่งของ และรายการจัดส่งอื่น ๆ ระหว่างหน่วยงานภายในมหาวิทยาลัยกรุงเทพ โดยใช้จุดรับ-ส่งส่วนกลาง (Central Hub) เป็นศูนย์กลางการรับเข้า คัดแยก มอบหมาย และนำส่ง พร้อมระบบติดตามสถานะและหลักฐานการส่งมอบแบบดิจิทัล

เป้าหมายหลัก:

- ลดการบันทึกและติดตามงานด้วยกระดาษหรือการสื่อสารหลายช่องทาง
- ตรวจสอบได้ว่ารายการอยู่ในขั้นตอนใดและอยู่ในความรับผิดชอบของใคร
- มีหลักฐานการรับเข้าและรับมอบปลายทาง
- มีข้อมูลสำหรับรายงานปริมาณงานและประสิทธิภาพการจัดส่ง
- ใช้งานง่ายบน Desktop, Tablet และ Mobile

## 2. MVP Scope

### MUST HAVE

1. โครงสร้างเว็บแอปและระบบนำทางหลัก
2. หน้าจอ Dashboard เบื้องต้นพร้อมข้อมูลตัวอย่างที่ระบุชัดว่าเป็น Demo
3. โครงหน้าจอรายการจัดส่งและหน้าติดตามสถานะ (UI shell เท่านั้นใน Module 1)
4. Layout สำหรับผู้ใช้งานและพื้นที่ผู้ดูแลระบบ (ยังไม่เปิดสิทธิ์จริงใน Module 1)
5. Responsive layout และองค์ประกอบ UI ที่ใช้ซ้ำได้
6. Loading, Empty, Error และ Not-found states สำหรับหน้าจอที่มีใน Module 1

### SHOULD HAVE (ภายหลัง MVP)

- QR Code สำหรับค้นหารายการ
- แนบภาพหรือ PDF ตามความจำเป็น
- LINE Notification
- Export รายงาน
- Dashboard สถิติและการวิเคราะห์ประสิทธิภาพ

### COULD HAVE

- แผนที่หรือ Heatmap ปริมาณงานรายหน่วยงาน
- แบบประเมินความพึงพอใจ
- การวิเคราะห์แนวโน้มปริมาณงาน

### LATER

- AI ช่วยจัดหมวดหมู่หรือสรุปข้อมูลรายการจัดส่ง
- AI วิเคราะห์แนวโน้มและเสนอแนะแนวทางเพิ่มประสิทธิภาพ

**ขอบเขต Module 1:** สร้างเฉพาะ Foundation และ UI เท่านั้น ห้ามทำระบบ Login จริง, เชื่อม Firestore, เขียนข้อมูลลง Google Sheets, เรียก LINE API, อัปโหลดไฟล์จริง หรือสร้างระบบสิทธิ์ที่ยังไม่ได้ตรวจสอบกฎ Firestore

## 3. Target Users and Roles

| Role | หน้าที่ |
|---|---|
| Sender | สร้างรายการจัดส่งและนำสิ่งของมาส่งที่ Central Hub |
| Hub Staff | รับเข้าที่จุดส่วนกลาง ตรวจสอบ คัดแยก และบันทึกการส่งออก |
| Delivery Staff | นำส่งรายการไปยังหน่วยงานปลายทาง |
| Recipient | ตรวจสอบและยืนยันรับรายการ พร้อมหลักฐานการรับ |
| System Admin | จัดการข้อมูลพื้นฐาน ผู้ใช้งาน บทบาท และการตั้งค่าระบบ |

ผู้ใช้หนึ่งคนอาจได้รับหลายบทบาท แต่การกำหนดบทบาทที่มีสิทธิ์พิเศษต้องควบคุมโดยผู้ดูแลระบบในโมดูลที่เกี่ยวข้อง

## 4. Security Level

**ระดับที่เลือก: Level 3**

แนวทางที่ต้องรองรับเมื่อพัฒนาโมดูลความปลอดภัย:

- Google Sign-In และตรวจสอบอีเมลโดเมน `@bu.ac.th`
- ตรวจสอบ Firebase Authentication identity
- ตรวจสอบสิทธิ์และเจ้าของข้อมูลตามบทบาท
- ตรวจสอบความถูกต้องของข้อมูลและการเปลี่ยนสถานะ
- ป้องกันการลงทะเบียนซ้ำและการยืนยันรับซ้ำ
- มี audit fields และประวัติเหตุการณ์ที่สำคัญ
- แสดงประกาศความเป็นส่วนตัวและแนวทางคุ้มครองข้อมูลส่วนบุคคลตาม PDPA
- ห้ามใส่ Secret, API key หรือ credential ใน Frontend หรือ Firestore

**ข้อจำกัดสำคัญ:** ผู้ใช้เลือกให้ใช้ไฟล์ `firestore.rules` ที่แนบมาโดยห้ามแก้ไข แต่ไฟล์ดังกล่าวยังไม่ได้รับการตรวจสอบในขั้นตอนนี้ ก่อน Module 3 ต้องตรวจสอบไฟล์จริงและทดสอบความเข้ากันได้ หากกฎเดิมไม่รองรับการทำงาน ห้ามแก้กฎเองหรือหลบเลี่ยงกฎ ต้องรายงานข้อจำกัดและขอการตัดสินใจจากผู้ใช้ก่อน

การลงทะเบียนอัตโนมัติที่เสนอ: ผู้ใช้ลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัย กรอกข้อมูลที่จำเป็น ระบบบันทึกคำขอลงทะเบียนโดยมีสถานะ `PENDING` จากนั้นผู้ดูแลตรวจสอบและอนุมัติก่อนให้สิทธิ์ใช้งานเต็มรูปแบบ ทั้งนี้การเขียน Google Sheets จะทำผ่าน Apps Script หลังตรวจสอบ Firebase ID token ไม่ใช่จาก Frontend โดยตรง

## 5. Main Workflow

### 5.1 Create and Drop Off

1. ผู้ส่งลงชื่อเข้าใช้
2. สร้างรายการและระบุประเภท/รายละเอียดสิ่งของ
3. ระบุผู้รับและหน่วยงานปลายทาง
4. ระบบสร้าง Tracking Number และ QR Code
5. ผู้ส่งนำรายการมาส่งที่ Central Hub
6. Hub Staff ตรวจสอบและยืนยันรับเข้า

### 5.2 Central Hub Processing

1. เจ้าหน้าที่สแกนหรือค้นหา Tracking Number
2. ตรวจสอบรายละเอียดรายการ
3. บันทึกการรับเข้าพร้อมผู้ปฏิบัติงานและเวลา
4. คัดแยกตามหน่วยงานปลายทาง
5. มอบหมายเจ้าหน้าที่นำส่ง
6. บันทึกการนำออกจาก Hub

### 5.3 Delivery and Proof of Delivery

1. เจ้าหน้าที่นำส่งรายการถึงหน่วยงานปลายทาง
2. ผู้รับตรวจสอบรายการและยืนยันตัวตน
3. ผู้รับลงลายเซ็นอิเล็กทรอนิกส์
4. ระบบบันทึกหลักฐาน ผู้รับ และเวลา
5. ระบบเปลี่ยนสถานะเป็นส่งมอบสำเร็จและแจ้งผู้ส่ง

## 6. Delivery States

| State | Meaning |
|---|---|
| `PENDING_DROP_OFF` | รอผู้ส่งนำรายการมาส่งที่ Hub |
| `RECEIVED_AT_HUB` | Hub รับรายการแล้ว |
| `SORTING` | กำลังคัดแยก |
| `READY_FOR_DELIVERY` | พร้อมนำส่ง |
| `OUT_FOR_DELIVERY` | อยู่ระหว่างนำส่ง |
| `DELIVERED` | ส่งมอบสำเร็จ |
| `DELIVERY_FAILED` | ส่งมอบไม่สำเร็จ |
| `RETURNED` | ส่งคืนต้นทาง |
| `CANCELLED` | ยกเลิกรายการ |

ทุกการเปลี่ยนสถานะต้องผ่านการตรวจสอบสิทธิ์และเงื่อนไขการเปลี่ยนสถานะ พร้อมบันทึกเหตุการณ์ที่ตรวจสอบย้อนหลังได้ ห้ามให้ Frontend เปลี่ยนสถานะสำคัญโดยไม่มีการตรวจสอบจากชั้นความปลอดภัย

## 7. Business Rules

1. ใช้อีเมลบัญชีมหาวิทยาลัยโดเมน `@bu.ac.th` สำหรับการเข้าสู่ระบบ
2. ข้อมูลบุคลากรอ้างอิงจาก Google Sheets ID ที่ผู้ใช้ให้ไว้ แท็บ `DATA`
3. ห้ามเปิดเผยข้อมูลบุคลากรทั้งหมดให้ผู้ใช้ทั่วไปค้นดูได้
4. การลงทะเบียนใหม่สร้างคำขอ `PENDING` และต้องได้รับการอนุมัติก่อนใช้สิทธิ์ภายใน
5. Tracking Number ต้องไม่ซ้ำและไม่ใช้เลขลำดับที่คาดเดาได้ง่าย
6. การรับเข้า Hub และการส่งมอบปลายทางต้องระบุผู้ปฏิบัติงานและเวลา
7. ผู้รับต้องผ่านการยืนยันตัวตน ไม่ใช้เพียงการกรอกรหัสบุคลากรเป็นหลักฐาน
8. รายการที่ส่งมอบสำเร็จแล้วห้ามแก้ไขประวัติเดิมโดยตรง ให้บันทึกเหตุการณ์แก้ไขเพิ่มเติมตามสิทธิ์
9. ไฟล์แนบเป็น Optional และต้องมีการควบคุมสิทธิ์เข้าถึง
10. การแจ้งเตือนล้มเหลวต้องไม่ทำให้ข้อมูลรายการจัดส่งหลักสูญหาย
11. ข้อมูลตัวอย่างในหน้าจอ Demo ต้องแยกจากข้อมูลจริงอย่างชัดเจน

## 8. Proposed Data Model

โครงสร้างเบื้องต้นเพื่อใช้พิจารณาใน Module 3 (ยังไม่สร้าง Collection ใน Module 1):

| Collection | Purpose | Key fields (proposed) |
|---|---|---|
| `users` | โปรไฟล์และสิทธิ์บุคลากร | `uid`, `email`, `staffId`, `name`, `departmentId`, `roles`, `accountStatus`, `createdAt`, `updatedAt` |
| `departments` | หน่วยงาน | `departmentId`, `name`, `active` |
| `deliveries` | รายการจัดส่ง | `trackingNo`, `type`, `description`, `senderUid`, `recipientUid`, `originDepartmentId`, `destinationDepartmentId`, `status`, `createdAt`, `updatedAt` |
| `deliveryEvents` | ประวัติเหตุการณ์ | `deliveryId`, `eventType`, `performedBy`, `timestamp`, `remark` |
| `deliveryAssignments` | การมอบหมายงาน | `deliveryId`, `staffUid`, `assignedBy`, `assignedAt`, `status` |
| `deliverySignatures` | หลักฐานรับมอบ | `deliveryId`, `recipientUid`, `signatureFileRef`, `signedAt` |
| `notifications` | ประวัติแจ้งเตือน | `deliveryId`, `channel`, `recipient`, `status`, `createdAt` |
| `systemSettings` | การตั้งค่าระบบ | ค่ากำหนดที่ Admin จัดการได้ |

หลีกเลี่ยงการอ่านทั้ง Collection โดยไม่จำเป็น ใช้ query ที่มีเงื่อนไขและ pagination และไม่สร้าง Realtime Listener เกินความจำเป็น

## 9. Authentication

- Provider ที่เลือก: Google Sign-In ผ่าน Firebase Authentication
- อนุญาตเฉพาะอีเมล `@bu.ac.th` หลังตรวจสอบอีเมลที่ผ่านการยืนยัน
- ตรวจสอบ Firebase ID token ที่ Apps Script ทุกครั้งก่อนทำงานที่ต้องใช้สิทธิ์หรือ Secret
- Frontend route guard เป็นเพียง UX layer ไม่ใช่ security boundary
- การอนุมัติบัญชีและการกำหนด Role ต้องตรวจสอบจากแหล่งข้อมูลที่เชื่อถือได้
- ห้ามเชื่อถือ `role` ที่ส่งมาจาก Client โดยไม่มีการตรวจสอบ

## 10. Firebase and File Strategy

### Firebase

- ใช้ Firebase Spark Plan เป็นข้อจำกัดด้านงบประมาณ
- ใช้ Firebase Authentication และ Cloud Firestore ตามความสามารถและโควตาของ Spark
- ไม่ใช้ Cloud Functions, Cloud Run หรือ Cloud Storage ในแผนฟรีนี้ เว้นแต่ผู้ใช้อนุมัติการเปลี่ยนแปลง
- ต้องยืนยัน Firestore database location ก่อนสร้างฐานข้อมูล เพราะเปลี่ยนภายหลังไม่ได้
- ห้ามแก้ไข `firestore.rules` ที่ผู้ใช้กำหนดให้คงเดิม

### File Attachment

- การแนบไฟล์เป็น Optional
- สำหรับไฟล์ PDF หรือภาพขนาดทั่วไป พิจารณา Google Drive และเก็บเฉพาะ metadata/reference ใน Firestore
- ไม่ใช้ Base64 สำหรับไฟล์ทั่วไป
- ลายเซ็นหรือ QR ขนาดเล็กอาจจัดเก็บเป็นข้อมูลขนาดเล็กได้เมื่อผ่านการพิจารณาข้อจำกัดและกฎความปลอดภัย
- ต้องกำหนดการเข้าถึงไฟล์ให้สอดคล้องกับสิทธิ์ผู้ใช้ ห้ามใช้ลิงก์สาธารณะกับเอกสารภายในโดยไม่มีการอนุมัติ

## 11. Integrations

| Integration | Purpose | Planned approach |
|---|---|---|
| Google Sheets | ทะเบียนบุคลากร แท็บ `DATA` | Google Apps Script Web App |
| Google Drive | ไฟล์แนบ | Apps Script/Drive permission strategy |
| LINE Messaging API | แจ้งเตือนผู้เกี่ยวข้อง | Apps Script proxy; Secret in Script Properties |
| Google AI Studio | ช่วยสร้างและแก้ไขโค้ด | ใช้ Build Mode; ไม่มี Gemini API key ใน Browser |

Apps Script ต้องตรวจสอบ Firebase ID token, ตรวจสอบข้อมูลนำเข้า, จำกัดปริมาณคำขอ และเก็บ Secret ใน Script Properties การเรียกจาก Client ใช้ POST และ `Content-Type: text/plain` ตามแนวทางที่กำหนดไว้ ต้องตรวจสอบโควตาปัจจุบันก่อนเปิดใช้จริง

## 12. Deployment

- Source control: GitHub
- Hosting ที่ผู้ใช้เลือก: Netlify
- Frontend: React
- Build tool: ให้ยืนยันจากโครงที่ Google AI Studio สร้างใน Module 1 ก่อนตรึงรายละเอียด
- Environment configuration: ใช้ environment variables ของแพลตฟอร์ม ห้ามฝัง Secret ใน source code
- Firebase web configuration ไม่ใช่ Secret แต่ Firestore Rules และ Authentication configuration ต้องตั้งค่าอย่างถูกต้อง
- ไม่ผูกบัตรเครดิตและไม่ใช้บริการที่ต้องเปิด Billing โดยไม่ได้รับอนุมัติ
- ต้องทดสอบ production build, refresh route, responsive layout และ environment configuration ก่อน Deploy

## 13. UI/UX Design System

### Visual Direction

- แนวทาง: Liquid Glass / Glassmorphism แบบเรียบง่าย
- พื้นหลังสีขาวอมเทาหรือ neutral
- ใช้พื้นผิวโปร่งแสง เงานุ่ม และ gradient เฉพาะองค์ประกอบที่สำคัญ
- สีส้มใช้เน้นการสร้างรายการ/Primary action
- สีน้ำเงินใช้ข้อมูลและการดำเนินการทั่วไป
- สีเขียวใช้สถานะสำเร็จ
- สีแดงใช้ข้อผิดพลาดหรือการยกเลิก
- ให้ความสำคัญกับ contrast และความอ่านง่ายมากกว่าความเงางาม
- ใช้ภาษาไทยเป็นหลักและเลือกฟอนต์ที่รองรับภาษาไทยอย่างชัดเจน
- ต้องรองรับ Desktop, Tablet และ Mobile
- ลดจำนวนเมนูและหลีกเลี่ยง Card/Panel ซ้อนกันโดยไม่จำเป็น

### Module 1 Screens

1. App shell พร้อมชื่อระบบและ navigation
2. Dashboard overview พร้อมข้อมูล Demo ที่ระบุชัดเจน
3. Deliveries list UI
4. Tracking detail UI พร้อม timeline ตัวอย่าง
5. Central Hub workspace UI shell
6. Admin workspace UI shell
7. Reusable buttons, inputs, badges, tables, dialogs, toast และ status indicators

หน้าจอใน Module 1 เป็น UI prototype เท่านั้น การกดปุ่มต้องมีพฤติกรรม UI ที่สมเหตุสมผล เช่น เปิดหน้า เปลี่ยนแท็บ เปิด dialog หรือแสดง toast แต่ห้ามแสดงว่าบันทึกข้อมูลจริงหรือส่ง LINE สำเร็จ

## 14. Decisions Log

| ID | Decision | Status |
|---|---|---|
| D-01 | Product name: BU Smart Delivery | Confirmed |
| D-02 | Workflow: Central Hub | Confirmed |
| D-03 | Security Level 3 | Confirmed |
| D-04 | File attachment: Optional | Confirmed |
| D-05 | Registration: Auto-submit, pending review before activation | Proposed interpretation; confirm |
| D-06 | Frontend: React | Confirmed |
| D-07 | Backend database: Firebase Firestore | Confirmed |
| D-08 | Authentication: Google Login | Confirmed |
| D-09 | Hosting: Netlify with GitHub | Confirmed |
| D-10 | Budget: no credit card / free tier only | Confirmed |
| D-11 | Existing `firestore.rules` must not be modified | Confirmed; file review pending |
| D-12 | UI: Liquid Glass / Glassmorphism | Confirmed |
| D-13 | Firestore location | Not decided; must confirm before database creation |
| D-14 | Thai date display: B.E. or A.D. | Not decided; ask before date-sensitive UI is finalized |

Architecture freeze applies after user approval. Do not silently change framework, collections, authentication, routes, hosting, or integrations.

## 15. Milestone Plan

| Module | Name | Scope |
|---|---|---|
| 1 | Foundation & UI | App shell, navigation, responsive layout, reusable UI, demo screens |
| 2 | Authentication & Registration | Google Sign-In, staff lookup, registration request |
| 3 | Database & Security | Firestore model, rules compatibility, access validation |
| 4 | Delivery Management | Create delivery, tracking number, QR, search |
| 5 | Central Hub Operations | Receive, sort, assign, dispatch |
| 6 | Recipient & Proof of Delivery | Recipient verification, signature, completion |
| 7 | Notification & Reports | LINE integration, dashboard, reports |
| 8 | Admin & Final QA | Admin management, security audit, regression and deployment QA |

---

# Module 1 — Foundation & UI

## 16. Module 1 Objective

สร้างโครงสร้าง Frontend ของ BU Smart Delivery ให้เป็นฐานสำหรับโมดูลถัดไป โดยเน้น UX/UI ที่ใช้งานง่าย สวยงามแบบ Liquid Glass และ Responsive โดยยังไม่เชื่อมต่อระบบจริง

### Scope

- สร้าง React application ตามโครงสร้างที่ Google AI Studio Build สร้างให้
- จัดระเบียบ components, pages, styles และ assets
- สร้าง App shell, navigation และ responsive layout
- สร้างหน้าจอ Dashboard, Deliveries, Tracking, Central Hub และ Admin แบบ Demo
- สร้าง reusable UI components
- ใช้ mock data ที่แยกจาก production data อย่างชัดเจน
- จัดการ UI states: loading, empty, error, success

### Out of Scope

- ไม่ทำ Google Login จริง
- ไม่เชื่อม Firebase หรือ Firestore
- ไม่อ่านหรือเขียน Google Sheets
- ไม่เชื่อม Google Drive หรือ LINE
- ไม่สร้างระบบสิทธิ์หรือระบบอนุมัติจริง
- ไม่สร้างการส่งมอบหรือลายเซ็นที่บันทึกจริง
- ไม่สร้าง API key หรือ Secret
- ไม่แก้ไขไฟล์ security rules

### Definition of Done

1. แอปเปิดได้โดยไม่มี compile/runtime error
2. เมนูหลักนำทางได้ครบทุกหน้าที่กำหนด
3. Layout ใช้งานได้บน Desktop, Tablet และ Mobile
4. UI มีภาษาไทยอ่านง่ายและองค์ประกอบสม่ำเสมอ
5. ปุ่มและ interaction ในขอบเขต Demo ทำงานตามที่ระบุ
6. ข้อมูล Demo มีป้ายกำกับว่าเป็นข้อมูลตัวอย่าง
7. ไม่มีการเชื่อมต่อหรือเขียนข้อมูลจริงโดยไม่ตั้งใจ
8. ไม่มี Secret/API key อยู่ใน Frontend
9. ไม่สร้างฟีเจอร์ที่เป็นเพียงปุ่มตกแต่งโดยไม่มีพฤติกรรม

---

## 17. Module 1 Implementation Prompt

### Use in Google AI Studio → Build → New App

```text
You are a senior frontend engineer and product UI/UX designer.

PROJECT:
BU Smart Delivery — a university internal document and parcel delivery management web application for Bangkok University.

OBJECTIVE:
Create the frontend foundation and a polished, responsive UI prototype for BU Smart Delivery. This is Module 1 only: Foundation & UI. Build a maintainable foundation for future modules. Do not implement backend functionality.

TECHNICAL REQUIREMENTS:
- Use React.
- Use the project structure and build tooling supported by Google AI Studio Build.
- Use reusable components and maintainable separation of pages, components, styles, and mock data.
- Do not add a backend or database in this module.
- Do not introduce paid services or services requiring a credit card.
- Do not add unnecessary dependencies.
- Keep the project runnable in the provided environment.

PRODUCT CONTEXT:
The system manages internal delivery of documents and parcels between university departments through a Central Hub.
The workflow will eventually include:
1. Sender creates a delivery request.
2. Sender drops off the item at the Central Hub.
3. Hub staff receive, sort, assign, and dispatch the item.
4. Delivery staff take it to the destination department.
5. Recipient verifies and signs for the item.
6. The system records delivery proof and status history.

DESIGN DIRECTION:
- Create a premium but practical Liquid Glass / Glassmorphism interface inspired by the user's reference image.
- Use a soft off-white or very light neutral background.
- Use translucent surfaces, subtle borders, soft shadows, restrained gradients, and polished rounded controls.
- Use orange for the primary create action, blue for general actions and information, green for successful states, and red for errors or cancellation.
- Prioritize readability and accessibility over decorative effects.
- Avoid excessive glass panels, nested cards, excessive gradients, or visual clutter.
- Use a Thai-capable font with clear Thai typography. Choose a suitable available font and ensure Thai text renders correctly.
- The main interface language must be Thai. Product name may remain “BU Smart Delivery”.
- Use consistent spacing, typography, icon sizing, border radius, and interaction states.
- Support desktop, tablet, and mobile screen sizes.

APPLICATION SHELL:
Create:
- A clear application header with BU Smart Delivery branding.
- A responsive sidebar on desktop and an appropriate mobile navigation pattern.
- A compact user profile area showing a clearly labeled demo user.
- A main content area with page title, short contextual description, and page actions.
- A restrained notification/toast area.
- A consistent page layout across all screens.

PAGES:
1. Dashboard
   - Summary metrics using clearly labeled DEMO data.
   - Recent delivery activity.
   - Delivery status overview.
   - A prominent “สร้างรายการจัดส่ง” action.
   - Do not imply that demo metrics are real university data.

2. Deliveries
   - A table/list of sample deliveries.
   - Search input and visual filter controls.
   - Columns or fields: Tracking No., item description, sender department, destination department, current status, created date.
   - Include useful empty and no-results states.
   - Search and local demo filters should work in the UI.

3. Tracking Detail
   - Show a sample tracking number.
   - Display sender, recipient, origin, destination, item description, and current status.
   - Display a vertical timeline for the Central Hub workflow.
   - Clearly label all records as demo data.

4. Central Hub
   - Create a Hub workspace UI shell.
   - Show sample incoming items, sorting queue, ready-for-delivery queue, and dispatched items.
   - Include visual actions such as viewing details and opening a demo status dialog.
   - Do not save or transmit real delivery records.

5. Admin
   - Create an Admin workspace UI shell.
   - Show demo sections for users, departments, roles, and system settings.
   - Do not implement real user administration, permissions, or settings persistence.
   - Clearly indicate that this is a UI preview only.

REUSABLE COMPONENTS:
- Primary, secondary, and icon buttons.
- Text inputs and search input.
- Select/filter controls.
- Status badges.
- Summary metric component.
- Data table/list.
- Delivery timeline.
- Modal/dialog.
- Toast notification.
- Loading skeleton.
- Empty state.
- Error state.
- Responsive navigation.

INTERACTIONS:
- Navigation items must navigate to the corresponding pages.
- Search and demo filters must operate on local mock data.
- The create-delivery button may open a clearly labeled demo form or preview dialog.
- Detail actions must open the sample tracking detail page.
- Demo status actions may show a preview dialog, but must not claim that a real delivery status was saved.
- Show clear success/error feedback for local UI-only actions.
- Do not leave decorative buttons that appear functional but do nothing. If an action is outside Module 1, visibly mark it as “ยังไม่เปิดใช้งาน” or disable it with an explanation.

MOCK DATA:
- Put mock data in a separate file/module.
- Use fictional sample names and departments.
- Use a visible “ข้อมูลตัวอย่าง (DEMO)” label wherever sample records or metrics appear.
- Never connect to or modify the real university staff spreadsheet.
- Never use real personal data.

LOADING / EMPTY / ERROR STATES:
- Include a reusable loading state.
- Include empty list and no search results states.
- Include a friendly error state with a retry UI where appropriate.
- Include success and error toast examples for local interactions.
- Do not simulate a successful backend save, authentication, file upload, or LINE notification.

SECURITY:
- This module is UI-only.
- Do not implement authentication or authorization.
- Do not add API keys, access tokens, passwords, or other secrets.
- Do not connect Firebase, Firestore, Google Sheets, Google Drive, or LINE.
- Do not create or modify firestore.rules.
- Do not expose real personal information.
- Do not present frontend route hiding as real security.

PRESERVE:
- Keep the project name BU Smart Delivery.
- Keep the Central Hub workflow described above.
- Keep the chosen React frontend.
- Keep the planned Netlify + GitHub deployment direction.
- Do not silently change the future architecture or add paid services.
- Do not rename or invent backend collections in this UI-only module.
- Do not implement features belonging to later modules.

OUT OF SCOPE:
- Google Sign-In.
- Firestore integration.
- Staff directory lookup.
- Registration approval.
- Real tracking number generation.
- Real QR generation or scanning.
- Real file upload.
- Digital signature capture and persistence.
- LINE Messaging API.
- Real admin permissions.
- Analytics backed by production data.

DEFINITION OF DONE:
- The app starts and builds without errors.
- All five pages render.
- Navigation works on desktop and mobile.
- Layout is responsive at common screen sizes.
- Thai text is readable and correctly rendered.
- Reusable UI components are used consistently.
- Demo search and filters work locally.
- Demo data is visibly labeled.
- Loading, empty, error, and success UI states are represented.
- No action falsely claims to save or send real data.
- No secret or API key is present in frontend source.
- No unrelated backend or later-module feature has been added.

Before finishing, summarize:
1. Files and folders created.
2. Pages and reusable components implemented.
3. Interactions that work in demo mode.
4. Any limitations or errors.
5. Exact steps to run and preview the app.
Do not claim the module is verified; the user must test it.
```

## 18. How to Test Module 1

หลัง Google AI Studio สร้างแอปแล้ว ให้ทดสอบตามลำดับ:

1. เปิด Preview → ต้องเห็นหน้า Dashboard ของ BU Smart Delivery
2. คลิกเมนู Deliveries → ต้องเห็นรายการตัวอย่าง
3. ทดลองค้นหา Tracking Number → รายการต้องกรองตามคำค้นได้
4. เปิด Tracking Detail → ต้องเห็น Timeline การส่งผ่าน Central Hub
5. ปรับขนาดหน้าจอเป็น Mobile → เมนูและเนื้อหาต้องไม่ล้นหน้าจอ
6. ทดลองปุ่มที่เปิด Dialog หรือ Toast → ต้องแสดงผลตามที่กำหนด และไม่กล่าวอ้างว่าบันทึกข้อมูลจริง

หากพบปัญหา ให้ส่งข้อความ Error จาก AI Studio หรือภาพหน้าจอ Console กลับมา เพื่อวิเคราะห์และแก้เฉพาะจุด

---

## 19. Project Status

| Item | Status |
|---|---|
| Discovery | Designed |
| Project Blueprint | Designed |
| Module 1 prompt | Designed |
| Module 1 implementation | Not started |
| Module 1 testing | Not started |
| Module 1 verification | Not verified |

**Next action:** ผู้ใช้ตรวจสอบและอนุมัติ Blueprint จากนั้นนำ Module 1 Implementation Prompt ไปใช้ใน Google AI Studio Build → New App และทดสอบก่อนเริ่ม Module 2.
