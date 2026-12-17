# Apps Script Backend Files

คัดลอกไฟล์ `.gs` ทั้งหมดและ `appsscript.json` เข้า Google Apps Script project เดียวกัน (ไฟล์ `.gs` ทำงานใน global scope ร่วมกัน)

- `Code.gs`: Web App entry point, action dispatch, response contract
- `Auth.gs`: Firebase ID Token verification, account/profile authorization, rate limiting
- `Firestore.gs`: Firestore REST adapter ใช้ OAuth token ของ Apps Script owner
- `Identity.gs`: exact email lookup จาก Google Sheets `DATA`, pending registration
- `Deliveries.gs`: create, transition, assign, attachments
- `ProofOfDelivery.gs`: recipient verification, private signature storage, evidence retrieval
- `Notifications.gs`: LINE Messaging API proxy
- `Reports.gs`: report aggregation
- `Admin.gs`: user approval, role, department, settings, sample seed, LINE ID mapping
- `Config.gs`: constants and Script Properties access

ตั้ง Script Properties และ Deploy ตาม `../../SECURITY_REVIEW_REQUIRED.md` ก่อนเรียกใช้งานจริง
