/** Verify Firebase ID tokens against Identity Toolkit; never trust client-supplied roles. */
function verifyFirebaseToken_(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 10000) throw apiError_('UNAUTHENTICATED', 'กรุณาเข้าสู่ระบบใหม่');
  const url = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(firebaseApiKey_());
  const response = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken }), muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw apiError_('INVALID_TOKEN', 'Token ไม่ถูกต้องหรือหมดอายุ');
  const result = JSON.parse(response.getContentText());
  const account = result.users && result.users[0];
  if (!account || account.disabled || account.emailVerified !== true) throw apiError_('EMAIL_NOT_VERIFIED', 'ต้องใช้อีเมลที่ผ่านการยืนยันแล้ว');
  const email = String(account.email || '').trim().toLowerCase();
  if (!email.endsWith('@' + CFG.UNIVERSITY_DOMAIN)) throw apiError_('DOMAIN_NOT_ALLOWED', 'อนุญาตเฉพาะบัญชี @bu.ac.th');
  return { uid: String(account.localId), email, name: String(account.displayName || ''), emailVerified: true };
}
function loadProfile_(identity) {
  const profile = fsGet_('users/' + identity.uid);
  if (!profile) return null;
  if (String(profile.email || '').toLowerCase() !== identity.email || profile.uid !== identity.uid) {
    throw apiError_('PROFILE_IDENTITY_MISMATCH', 'ข้อมูลโปรไฟล์ไม่ตรงกับบัญชีที่ยืนยันตัวตน');
  }
  return profile;
}
function requireActive_(identity, allowedRoles) {
  const profile = loadProfile_(identity);
  if (!profile || profile.accountStatus !== 'ACTIVE') throw apiError_('ACCOUNT_PENDING', 'บัญชียังไม่ได้รับอนุมัติ');
  if (allowedRoles && !allowedRoles.includes(profile.role)) throw apiError_('FORBIDDEN', 'บัญชีไม่มีสิทธิ์ดำเนินการนี้');
  return profile;
}
function isAdmin_(identity, profile) {
  return bootstrapAdmins_().includes(identity.email) || Boolean(profile && profile.accountStatus === 'ACTIVE' && profile.role === 'System Admin');
}
function requireAdmin_(identity, profile) {
  if (!isAdmin_(identity, profile)) throw apiError_('FORBIDDEN', 'เฉพาะผู้ดูแลระบบเท่านั้น');
}

function enforceRateLimit_(identity, action) {
  const cache = CacheService.getScriptCache();
  const key = 'rl:' + identity.uid + ':' + action.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60);
  const lock = LockService.getScriptLock();
  lock.waitLock(3000);
  try {
    const count = Number(cache.get(key) || 0) + 1;
    if (count > 60) throw apiError_('RATE_LIMITED', 'มีการเรียกใช้งานถี่เกินไป กรุณารอสักครู่');
    cache.put(key, String(count), 60);
  } finally { lock.releaseLock(); }
}
