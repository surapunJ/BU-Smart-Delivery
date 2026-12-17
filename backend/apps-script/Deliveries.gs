const TRANSITIONS = Object.freeze({
  'Hub Staff': {
    PENDING_DROP_OFF: ['RECEIVED_AT_HUB'], RECEIVED_AT_HUB: ['SORTING'], SORTING: ['READY_FOR_DELIVERY'],
    DELIVERY_FAILED: ['READY_FOR_DELIVERY', 'RETURNED']
  },
  'Delivery Staff': { READY_FOR_DELIVERY: ['OUT_FOR_DELIVERY'], OUT_FOR_DELIVERY: ['DELIVERY_FAILED'] },
  'System Admin': {
    PENDING_DROP_OFF: ['RECEIVED_AT_HUB'], RECEIVED_AT_HUB: ['SORTING'], SORTING: ['READY_FOR_DELIVERY'],
    READY_FOR_DELIVERY: ['OUT_FOR_DELIVERY'], OUT_FOR_DELIVERY: ['DELIVERY_FAILED'], DELIVERY_FAILED: ['READY_FOR_DELIVERY', 'RETURNED']
  }
});
function createDeliveryApi_(identity, payload) {
  const profile = requireActive_(identity, ['Sender', 'Hub Staff', 'Delivery Staff', 'System Admin']);
  const description = String(payload.description || '').trim();
  const recipientName = String(payload.recipientName || '').trim();
  const recipientEmail = String(payload.recipientEmail || '').trim().toLowerCase();
  const originDepartment = String(payload.originDepartment || profile.department).trim();
  const destinationDepartment = String(payload.destinationDepartment || '').trim();
  const itemType = String(payload.itemType || 'DOCUMENT');
  if (description.length < 4 || description.length > 300 || !recipientName || !originDepartment || !destinationDepartment) throw apiError_('VALIDATION_ERROR', 'กรุณากรอกข้อมูลรายการจัดส่งให้ครบถ้วน');
  if (!['DOCUMENT', 'PARCEL', 'EQUIPMENT'].includes(itemType)) throw apiError_('VALIDATION_ERROR', 'ประเภทสิ่งของไม่ถูกต้อง');
  if (!recipientEmail || !recipientEmail.endsWith('@' + CFG.UNIVERSITY_DOMAIN)) throw apiError_('INVALID_RECIPIENT', 'ต้องระบุอีเมลผู้รับ @bu.ac.th เพื่อยืนยันตัวตนตอนรับมอบ');
  const trackingNo = makeTrackingNo_();
  const id = trackingNo; // Firestore create-only document ID enforces tracking number uniqueness.
  const stamp = nowIso_();
  const record = {
    trackingNo, itemType, description, urgent: payload.urgent === true,
    senderUid: identity.uid, senderName: profile.name, originDepartment,
    recipientName, recipientEmail, destinationDepartment,
    status: 'PENDING_DROP_OFF', note: String(payload.note || '').slice(0, 300),
    createdAt: stamp, updatedAt: stamp
  };
  const eventId = randomId_();
  fsWrite_([
    { path: 'deliveries/' + id, data: record, createOnly: true },
    { path: 'deliveries/' + id + '/events/' + eventId, data: {
      state: 'PENDING_DROP_OFF', title: 'สร้างรายการจัดส่งแล้ว · รอนำส่งที่ Central Hub',
      actorUid: identity.uid, actorName: profile.name, actorRole: profile.role,
      location: originDepartment, createdAt: stamp
    }, createOnly: true }
  ]);
  return { id, trackingNo, status: record.status, createdAt: stamp };
}
function canAccessDelivery_(identity, profile, delivery) {
  return isAdmin_(identity, profile) || ['Hub Staff', 'Delivery Staff'].includes(profile && profile.role) ||
    delivery.senderUid === identity.uid || String(delivery.recipientEmail || '').toLowerCase() === identity.email;
}
function transitionDeliveryApi_(identity, payload) {
  const profile = requireActive_(identity, ['Sender', 'Hub Staff', 'Delivery Staff', 'System Admin']);
  const id = safeId_(payload.deliveryId);
  const deliveryDoc = fsGetDoc_('deliveries/' + id);
  const delivery = deliveryDoc && deliveryDoc.data;
  if (!delivery) throw apiError_('NOT_FOUND', 'ไม่พบรายการจัดส่ง');
  const next = String(payload.nextState || '');
  const current = String(delivery.status || '');
  if (profile.role === 'Delivery Staff' && ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY'].includes(current) && delivery.assignedCourierUid !== identity.uid) throw apiError_('NOT_ASSIGNED', 'รายการนี้ยังไม่ได้มอบหมายให้บัญชีของคุณ');
  if (['DELIVERED', 'RETURNED', 'CANCELLED'].includes(current)) throw apiError_('TERMINAL_STATE', 'รายการสิ้นสุดแล้ว ไม่สามารถเปลี่ยนสถานะได้');
  let allowed = [];
  if (delivery.senderUid === identity.uid && current === 'PENDING_DROP_OFF') allowed = ['CANCELLED'];
  else allowed = (TRANSITIONS[profile.role] && TRANSITIONS[profile.role][current]) || [];
  if (!allowed.includes(next)) throw apiError_('INVALID_TRANSITION', 'ไม่มีสิทธิ์เปลี่ยนสถานะจาก ' + current + ' เป็น ' + next);
  const stamp = nowIso_();
  const eventId = randomId_();
  const updated = { status: next, updatedAt: stamp };
  if (next === 'OUT_FOR_DELIVERY') updated.assignedCourier = profile.name;
  fsWrite_([
    { path: 'deliveries/' + id, data: updated, updateMask: Object.keys(updated), precondition: deliveryDoc.updateTime },
    { path: 'deliveries/' + id + '/events/' + eventId, data: {
      state: next, title: next, actorUid: identity.uid, actorName: profile.name,
      actorRole: profile.role, location: next === 'OUT_FOR_DELIVERY' ? 'ระหว่างนำส่ง' : 'Central Hub',
      remark: String(payload.remark || '').slice(0, 300), createdAt: stamp
    }, createOnly: true }
  ]);
  try { sendNotificationApi_(identity, { deliveryId: id, event: next }); } catch (notificationError) { console.warn('Notification failed after status commit: ' + (notificationError.code || 'ERROR')); }
  return { deliveryId: id, status: next, updatedAt: stamp };
}
function uploadAttachmentApi_(identity, payload) {
  const profile = requireActive_(identity, ['Sender', 'Hub Staff', 'Delivery Staff', 'System Admin']);
  const id = safeId_(payload.deliveryId);
  const delivery = fsGet_('deliveries/' + id);
  if (!delivery || !canAccessDelivery_(identity, profile, delivery)) throw apiError_('FORBIDDEN', 'ไม่มีสิทธิ์แนบไฟล์รายการนี้');
  const dataUrl = String(payload.dataUrl || '');
  const match = dataUrl.match(/^data:(application\/pdf|image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw apiError_('INVALID_FILE', 'รองรับเฉพาะ PDF, PNG และ JPEG');
  const bytes = Utilities.base64Decode(match[2]);
  if (bytes.length > CFG.MAX_ATTACHMENT_BYTES) throw apiError_('FILE_TOO_LARGE', 'ไฟล์ต้องมีขนาดไม่เกิน 8 MB');
  const folderId = prop_('PRIVATE_DRIVE_FOLDER_ID', true);
  const folder = DriveApp.getFolderById(folderId);
  const name = 'BU-' + delivery.trackingNo + '-' + Date.now() + (match[1] === 'application/pdf' ? '.pdf' : match[1] === 'image/png' ? '.png' : '.jpg');
  const file = folder.createFile(Utilities.newBlob(bytes, match[1], name));
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  const attachmentId = randomId_();
  const stamp = nowIso_();
  try {
    fsWrite_([{ path: 'deliveries/' + id + '/attachments/' + attachmentId, data: {
      fileId: file.getId(), fileName: name, mimeType: match[1], sizeBytes: bytes.length,
      uploadedBy: identity.uid, createdAt: stamp
    }, createOnly: true }]);
  } catch (error) {
    try { file.setTrashed(true); } catch (cleanupError) { console.warn('Private attachment cleanup failed'); }
    throw error;
  }
  return { attachmentId, fileName: name, sizeBytes: bytes.length, access: 'PRIVATE' };
}

function listAvailableCouriers_(identity) {
  const profile = requireActive_(identity, ['Hub Staff', 'System Admin']);
  return fsListAll_('users', 1000).rows
    .filter(row => row.data.accountStatus === 'ACTIVE' && row.data.role === 'Delivery Staff')
    .map(row => ({ uid: row.id, name: row.data.name || '', department: row.data.department || '' }));
}
function assignDeliveryCourierApi_(identity, payload) {
  const actor = requireActive_(identity, ['Hub Staff', 'System Admin']);
  const id = safeId_(payload.deliveryId);
  const courierUid = safeId_(payload.courierUid);
  const deliveryDoc = fsGetDoc_('deliveries/' + id);
  const delivery = deliveryDoc && deliveryDoc.data;
  if (!delivery) throw apiError_('NOT_FOUND', 'ไม่พบรายการจัดส่ง');
  if (delivery.status !== 'READY_FOR_DELIVERY') throw apiError_('INVALID_DELIVERY_STATE', 'มอบหมายได้เฉพาะรายการที่พร้อมนำส่ง');
  const courier = fsGet_('users/' + courierUid);
  if (!courier || courier.accountStatus !== 'ACTIVE' || courier.role !== 'Delivery Staff') throw apiError_('INVALID_COURIER', 'ผู้รับมอบหมายต้องเป็น Delivery Staff ที่ ACTIVE');
  const stamp = nowIso_(); const assignmentId = randomId_(); const eventId = randomId_();
  fsWrite_([
    { path: 'deliveries/' + id, data: { assignedCourierUid: courierUid, assignedCourier: courier.name, updatedAt: stamp }, updateMask: ['assignedCourierUid', 'assignedCourier', 'updatedAt'], precondition: deliveryDoc.updateTime },
    { path: 'deliveryAssignments/' + assignmentId, data: { deliveryId: id, staffUid: courierUid, assignedBy: identity.uid, assignedAt: stamp, status: 'ACTIVE' }, createOnly: true },
    { path: 'deliveries/' + id + '/events/' + eventId, data: { state: delivery.status, title: 'มอบหมายเจ้าหน้าที่นำส่ง', actorUid: identity.uid, actorName: actor.name, actorRole: actor.role, location: 'Central Hub', remark: 'มอบหมายให้ ' + String(courier.name || '').slice(0, 100), createdAt: stamp }, createOnly: true }
  ]);
  return { deliveryId: id, courierUid, courierName: courier.name, assignedAt: stamp };
}
