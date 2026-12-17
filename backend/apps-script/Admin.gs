function adminListUsers_(identity) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  return fsListAll_('users', 1000).rows.map(row => ({
    uid: row.id, email: row.data.email || '', name: row.data.name || '',
    department: row.data.department || '', role: row.data.role || 'Sender',
    accountStatus: row.data.accountStatus || 'PENDING', pdpaAccepted: row.data.pdpaAccepted === true
  }));
}
function adminUpdateUser_(identity, payload) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const uid = safeId_(payload.uid);
  if (uid === identity.uid && payload.accountStatus === 'PENDING') throw apiError_('SELF_LOCKOUT', 'ไม่สามารถระงับบัญชีผู้ดูแลที่กำลังใช้งานได้');
  if (uid === identity.uid && payload.role && payload.role !== 'System Admin') throw apiError_('SELF_DEMOTION', 'ไม่สามารถลดบทบาทผู้ดูแลระบบของบัญชีที่กำลังใช้งานได้');
  const target = fsGet_('users/' + uid);
  if (!target) throw apiError_('NOT_FOUND', 'ไม่พบผู้ใช้งาน');
  const role = String(payload.role || target.role);
  const status = String(payload.accountStatus || target.accountStatus);
  if (!CFG.ROLES.includes(role) || !['ACTIVE', 'PENDING'].includes(status)) throw apiError_('VALIDATION_ERROR', 'บทบาทหรือสถานะไม่ถูกต้อง');
  fsWrite_([{ path: 'users/' + uid, data: { role, accountStatus: status, updatedAt: nowIso_() }, updateMask: ['role', 'accountStatus', 'updatedAt'] }]);
  audit_('admin.users.update', identity.uid, '', 'success', 'target=' + uid);
  return { uid, updated: true };
}
function adminListDepartments_(identity) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  return fsListAll_('departments', 500).rows.map(row => ({
    id: row.id, code: row.data.code || '', name: row.data.name || '',
    building: row.data.building || '', active: row.data.active === true
  }));
}
function adminUpsertDepartment_(identity, payload) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const id = safeId_(payload.id || randomId_());
  const code = String(payload.code || '').trim().toUpperCase();
  const name = String(payload.name || '').trim();
  const building = String(payload.building || '').trim();
  if (!/^[A-Z0-9_-]{2,32}$/.test(code) || !name || name.length > 120 || building.length > 100) throw apiError_('VALIDATION_ERROR', 'ข้อมูลหน่วยงานไม่ถูกต้อง');
  const previous = fsGet_('departments/' + id);
  const stamp = nowIso_();
  const data = { code, name, building, active: payload.active !== false, updatedAt: stamp };
  if (!previous) data.createdAt = stamp;
  fsWrite_([{ path: 'departments/' + id, data, createOnly: !previous, updateMask: previous ? Object.keys(data) : undefined }]);
  return { id, saved: true };
}
function adminGetSettings_(identity) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const settings = fsGet_('systemSettings/general') || {};
  // Never return secrets or credentials from settings.
  return { notificationsEnabled: settings.notificationsEnabled === true, maintenanceMode: settings.maintenanceMode === true };
}
function adminUpdateSettings_(identity, payload) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const allowed = {
    notificationsEnabled: Boolean(payload.notificationsEnabled),
    maintenanceMode: Boolean(payload.maintenanceMode),
    updatedAt: nowIso_(), updatedBy: identity.uid
  };
  fsWrite_([{ path: 'systemSettings/general', data: allowed }]);
  return { saved: true };
}

function adminSeedSamples_(identity) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  if (prop_('SAMPLE_SEED_DONE', false) === 'true') throw apiError_('ALREADY_SEEDED', 'นำเข้าข้อมูลทดสอบแล้ว หากต้องการเริ่มใหม่ให้ผู้ดูแลรีเซ็ต Script Property SAMPLE_SEED_DONE');
  const samples = [
    { itemType: 'DOCUMENT', description: 'เอกสารตัวอย่างสำหรับทดสอบ Hub', recipientName: 'ผู้รับตัวอย่าง A', originDepartment: actor.department, destinationDepartment: 'สำนักทะเบียน', status: 'PENDING_DROP_OFF' },
    { itemType: 'PARCEL', description: 'พัสดุสำนักงานตัวอย่าง', recipientName: 'ผู้รับตัวอย่าง B', originDepartment: actor.department, destinationDepartment: 'ฝ่ายการเงิน', status: 'PENDING_DROP_OFF' },
    { itemType: 'EQUIPMENT', description: 'อุปกรณ์สำนักงานตัวอย่าง', recipientName: 'ผู้รับตัวอย่าง C', originDepartment: actor.department, destinationDepartment: 'คณะนิเทศศาสตร์', status: 'PENDING_DROP_OFF' }
  ];
  const writes = [];
  samples.forEach(sample => {
    const trackingNo = makeTrackingNo_(); const id = trackingNo; const eventId = randomId_(); const stamp = nowIso_();
    writes.push({ path: 'deliveries/' + id, data: {
      trackingNo, itemType: sample.itemType, description: sample.description, urgent: false,
      senderUid: identity.uid, senderName: actor.name, originDepartment: sample.originDepartment,
      recipientName: sample.recipientName, destinationDepartment: sample.destinationDepartment,
      status: 'PENDING_DROP_OFF', createdAt: stamp, updatedAt: stamp
    }, createOnly: true });
    writes.push({ path: 'deliveries/' + id + '/events/' + eventId, data: {
      state: 'PENDING_DROP_OFF', title: 'สร้างรายการทดสอบ', actorUid: identity.uid,
      actorName: actor.name, actorRole: actor.role, location: sample.originDepartment,
      remark: 'รายการทดสอบที่สร้างโดยผู้ดูแลระบบ', createdAt: stamp
    }, createOnly: true });
  });
  fsWrite_(writes);
  PropertiesService.getScriptProperties().setProperty('SAMPLE_SEED_DONE', 'true');
  return { created: samples.length };
}

function adminLinkLineUser_(identity, payload) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const uid = safeId_(payload.uid);
  const target = fsGet_('users/' + uid);
  if (!target) throw apiError_('NOT_FOUND', 'ไม่พบผู้ใช้งาน');
  const lineUserId = String(payload.lineUserId || '').trim();
  if (!/^U[0-9a-f]{32}$/i.test(lineUserId)) throw apiError_('INVALID_LINE_ID', 'LINE User ID ต้องเป็นรูปแบบ U ตามที่ LINE กำหนด');
  fsWrite_([{ path: 'userIntegrations/' + uid, data: { uid, lineUserId, updatedAt: nowIso_(), updatedBy: identity.uid } }]);
  return { uid, linked: true };
}
