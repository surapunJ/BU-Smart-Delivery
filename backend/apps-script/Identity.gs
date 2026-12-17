function lookupStaff_(identity, payload) {
  const requestedEmail = String(payload.email || identity.email).trim().toLowerCase();
  if (requestedEmail !== identity.email) throw apiError_('FORBIDDEN', 'ค้นหาได้เฉพาะข้อมูลบุคลากรของบัญชีที่เข้าสู่ระบบ');
  const spreadsheetId = prop_('STAFF_SPREADSHEET_ID', true);
  const sheetName = prop_('STAFF_SHEET_NAME', false) || 'DATA';
  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(sheetName);
  if (!sheet) throw apiError_('STAFF_DIRECTORY_MISSING', 'ไม่พบแท็บทะเบียนบุคลากร');
  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return { found: false };
  const headers = values[0].map(v => String(v).trim().toLowerCase());
  const emailIndex = headers.findIndex(h => ['email', 'e-mail', 'อีเมล', 'อีเมล์'].includes(h));
  const nameIndex = headers.findIndex(h => ['name', 'ชื่อ-นามสกุล', 'ชื่อ', 'ชื่อบุคลากร'].includes(h));
  const deptIndex = headers.findIndex(h => ['department', 'หน่วยงาน', 'คณะ/หน่วยงาน', 'สังกัด'].includes(h));
  const staffIndex = headers.findIndex(h => ['staffid', 'รหัสบุคลากร', 'รหัสพนักงาน'].includes(h));
  if (emailIndex < 0) throw apiError_('STAFF_DIRECTORY_SCHEMA', 'ทะเบียนบุคลากรต้องมีคอลัมน์ Email');
  const row = values.slice(1).find(r => String(r[emailIndex] || '').trim().toLowerCase() === requestedEmail);
  if (!row) return { found: false };
  return {
    found: true,
    email: requestedEmail,
    name: nameIndex >= 0 ? String(row[nameIndex] || '').trim() : identity.name,
    department: deptIndex >= 0 ? String(row[deptIndex] || '').trim() : '',
    staffId: staffIndex >= 0 ? String(row[staffIndex] || '').trim() : ''
  };
}
function submitRegistration_(identity, payload) {
  if (loadProfile_(identity)) throw apiError_('ALREADY_REGISTERED', 'บัญชีนี้มีโปรไฟล์ในระบบแล้ว');
  const staff = lookupStaff_(identity, { email: identity.email });
  if (!staff.found) throw apiError_('STAFF_NOT_FOUND', 'ไม่พบอีเมลในทะเบียนบุคลากรของมหาวิทยาลัย');
  const profile = {
    uid: identity.uid, email: identity.email,
    name: String(staff.name || payload.name || identity.name).trim().slice(0, 100),
    department: String(staff.department || payload.department || '').trim().slice(0, 120),
    role: bootstrapAdmins_().includes(identity.email) ? 'System Admin' : 'Sender',
    accountStatus: bootstrapAdmins_().includes(identity.email) ? 'ACTIVE' : 'PENDING',
    pdpaAccepted: payload.pdpaAccepted === true,
    createdAt: nowIso_(), updatedAt: nowIso_()
  };
  if (!profile.pdpaAccepted || !profile.name || !profile.department) throw apiError_('VALIDATION_ERROR', 'กรุณายอมรับประกาศความเป็นส่วนตัวและตรวจสอบข้อมูลให้ครบ');
  fsWrite_([{ path: 'users/' + identity.uid, data: profile, createOnly: true }]);
  return { submitted: true, accountStatus: profile.accountStatus, profile: { name: profile.name, department: profile.department, role: profile.role } };
}
