/** Firestore REST adapter. Server-side Apps Script identity is used; all authorization is enforced before writes. */
function firestoreBase_() {
  return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(projectId_()) + '/databases/' + encodeURIComponent(databaseId_()) + '/documents';
}
function fsRequest_(url, method, body) {
  const response = UrlFetchApp.fetch(url, {
    method: method || 'get', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: body ? JSON.stringify(body) : undefined, muteHttpExceptions: true
  });
  const code = response.getResponseCode();
  const text = response.getContentText();
  if (code === 404) return null;
  if (code < 200 || code >= 300) {
    console.error('Firestore REST error ' + code + ': ' + text.slice(0, 500));
    throw apiError_('DATABASE_ERROR', 'ไม่สามารถดำเนินการกับฐานข้อมูลได้');
  }
  return text ? JSON.parse(text) : {};
}
function fsEncodeValue_(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return { timestampValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(fsEncodeValue_) } };
  if (typeof value === 'object') {
    const fields = {};
    Object.keys(value).forEach(k => fields[k] = fsEncodeValue_(value[k]));
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}
function fsDecodeValue_(value) {
  if (!value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(fsDecodeValue_);
  if ('mapValue' in value) return fsDecodeFields_(value.mapValue.fields || {});
  return null;
}
function fsDecodeFields_(fields) {
  const result = {};
  Object.keys(fields || {}).forEach(k => result[k] = fsDecodeValue_(fields[k]));
  return result;
}
function fsGetDoc_(path) {
  const result = fsRequest_(firestoreBase_() + '/' + path.split('/').map(encodeURIComponent).join('/'), 'get');
  return result ? { data: fsDecodeFields_(result.fields || {}), updateTime: result.updateTime || '' } : null;
}
function fsGet_(path) {
  const result = fsGetDoc_(path);
  return result ? result.data : null;
}
function fsQueryEqual_(collectionPath, field, value) {
  const parts = collectionPath.split('/');
  const parent = parts.length > 1 ? firestoreBase_() + '/' + parts.slice(0, -1).map(encodeURIComponent).join('/') : firestoreBase_();
  const collectionId = parts[parts.length - 1];
  const body = { structuredQuery: {
    from: [{ collectionId }],
    where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: fsEncodeValue_(value) } },
    limit: 10
  } };
  const result = fsRequest_(parent + ':runQuery', 'post', body) || [];
  return result.filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), data: fsDecodeFields_(x.document.fields || {}) }));
}
function fsListAll_(collectionPath, maxDocs) {
  const cap = Math.min(maxDocs || 2000, 5000);
  let token = ''; let all = [];
  while (all.length < cap) {
    let url = firestoreBase_() + '/' + collectionPath.split('/').map(encodeURIComponent).join('/') + '?pageSize=100';
    if (token) url += '&pageToken=' + encodeURIComponent(token);
    const result = fsRequest_(url, 'get');
    if (!result) break;
    all = all.concat((result.documents || []).map(doc => ({ id: doc.name.split('/').pop(), data: fsDecodeFields_(doc.fields || {}) })));
    token = result.nextPageToken || '';
    if (!token) break;
  }
  return { rows: all.slice(0, cap), truncated: all.length >= cap && Boolean(token) };
}
function fsList_(collectionPath, pageSize) {
  const result = fsRequest_(firestoreBase_() + '/' + collectionPath.split('/').map(encodeURIComponent).join('/') + '?pageSize=' + Math.min(pageSize || 50, CFG.MAX_PAGE_SIZE), 'get');
  return (result && result.documents ? result.documents : []).map(doc => ({
    id: doc.name.split('/').pop(), data: fsDecodeFields_(doc.fields || {})
  }));
}
function fsWrite_(writes) {
  const url = firestoreBase_() + ':commit';
  const body = { writes: writes.map(write => {
    if (write.delete) return { delete: firestoreBase_() + '/' + write.delete };
    const fields = {};
    Object.keys(write.data || {}).forEach(k => fields[k] = fsEncodeValue_(write.data[k]));
    const update = { name: firestoreBase_() + '/' + write.path, fields };
    const out = { update };
    if (write.createOnly) out.currentDocument = { exists: false };
    else if (write.precondition) out.currentDocument = { updateTime: write.precondition };
    if (write.updateMask) out.updateMask = { fieldPaths: write.updateMask };
    return out;
  }) };
  return fsRequest_(url, 'post', body);
}
function safeId_(value) {
  const id = String(value || '');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw apiError_('INVALID_ID', 'รหัสข้อมูลไม่ถูกต้อง');
  return id;
}
function randomId_() { return Utilities.getUuid().replace(/-/g, ''); }
function makeTrackingNo_() { return 'BU-' + Utilities.getUuid().slice(0, 8).toUpperCase(); }
