/** BU Smart Delivery Private API configuration. Set all values in Script Properties. */
const CFG = Object.freeze({
  API_VERSION: '1.0.0',
  UNIVERSITY_DOMAIN: 'bu.ac.th',
  MAX_BODY_BYTES: 12 * 1024 * 1024,
  MAX_SIGNATURE_BYTES: 700 * 1024,
  MAX_ATTACHMENT_BYTES: 8 * 1024 * 1024,
  MAX_PAGE_SIZE: 100,
  DELIVERY_STATES: [
    'PENDING_DROP_OFF', 'RECEIVED_AT_HUB', 'SORTING', 'READY_FOR_DELIVERY',
    'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNED', 'CANCELLED'
  ],
  ROLES: ['Sender', 'Hub Staff', 'Delivery Staff', 'Recipient', 'System Admin']
});

function prop_(key, required) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (required && !value) throw apiError_('CONFIG_MISSING', 'ระบบยังไม่ได้ตั้งค่า ' + key);
  return value || '';
}
function projectId_() { return prop_('FIREBASE_PROJECT_ID', true); }
function databaseId_() { return prop_('FIRESTORE_DATABASE_ID', false) || '(default)'; }
function firebaseApiKey_() { return prop_('FIREBASE_WEB_API_KEY', true); }
function bootstrapAdmins_() {
  return prop_('BOOTSTRAP_ADMIN_EMAILS', false).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}
function nowIso_() { return new Date().toISOString(); }
function apiError_(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}
function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
function audit_(action, uid, requestId, outcome, detail) {
  const safe = { at: nowIso_(), action, uid: uid || 'anonymous', requestId: requestId || '', outcome, detail: String(detail || '').slice(0, 300) };
  console.log(JSON.stringify(safe));
}
