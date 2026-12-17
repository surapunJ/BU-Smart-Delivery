# BU Smart Delivery — Module 1

เว็บแอปต้นแบบสำหรับบริหารจัดการการรับ-ส่งเอกสารและสิ่งของภายในมหาวิทยาลัยกรุงเทพ ผ่าน Central Hub

> **Module 1: Foundation & UI Prototype** — ใช้ข้อมูลตัวอย่าง (DEMO) เท่านั้น ยังไม่มีการเชื่อมต่อระบบหลังบ้านหรือบันทึกข้อมูลจริง

## ข้อกำหนด

- Node.js รุ่นที่รองรับ Vite 8 (แนะนำ Node.js 20.19+ หรือ 22.12+)
- npm

## เริ่มต้นใช้งาน

```bash
npm install
npm run dev
```

## คำสั่งที่ใช้ได้

```bash
npm run dev      # เปิด development server
npm run build    # สร้าง production build
npm run preview  # preview production build
npm run lint     # ตรวจ TypeScript
npm test         # รัน unit tests
```

## ขอบเขตและความปลอดภัย

- ไม่มี Google Sign-In, Firebase/Firestore, Google Sheets, Google Drive หรือ LINE integration ใน Module 1
- ไม่มีการใช้ API key หรือ Secret ใน Frontend
- ข้อมูลและการเปลี่ยนสถานะเป็นการจำลองภายในหน้าเว็บเท่านั้น
- ห้ามใช้ข้อมูลส่วนบุคคลจริงในชุดข้อมูลตัวอย่าง
