# BU Smart Delivery

เว็บแอปพลิเคชันสำหรับบริหารจัดการการรับ-ส่งเอกสารและสิ่งของภายในมหาวิทยาลัยกรุงเทพ ผ่าน Central Hub

> รองรับทั้งโหมดข้อมูลตัวอย่าง (DEMO) จาก Module 1 และการเชื่อมต่อจริงกับ Firebase Authentication (Google Sign-In) + Cloud Firestore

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

- รองรับโหมด Demo สำหรับดูตัวอย่างหน้าจอโดยไม่ต้องเข้าสู่ระบบ
- เมื่อเข้าสู่ระบบด้วย Google Sign-In ระบบจะซิงค์ข้อมูลกับ Cloud Firestore ภายใต้กฎความปลอดภัยใน `firestore.rules`
- ไม่มีการเก็บ API key หรือ Secret ลับในโค้ดฝั่ง Frontend
- ข้อมูลตัวอย่างในโหมด Demo ไม่ใช่ข้อมูลส่วนบุคคลจริง
