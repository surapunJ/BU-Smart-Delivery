/** Entry point. Deploy as Web App, execute as owner, allow access to anyone; all calls require a verified Firebase ID token. */
function doGet() {
  return jsonResponse_({ ok: true, service: 'BU Smart Delivery Private API', version: CFG.API_VERSION, message: 'POST authenticated requests only' });
}
function doPost(e) {
  let requestId = '';
  let identity = null;
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (raw.length > CFG.MAX_BODY_BYTES) throw apiError_('PAYLOAD_TOO_LARGE', 'ข้อมูลคำขอมีขนาดใหญ่เกินกำหนด');
    const request = JSON.parse(raw || '{}');
    requestId = String(request.requestId || '').slice(0, 80);
    if (!request.action || String(request.action).length > 80 || !request.idToken) throw apiError_('BAD_REQUEST', 'คำขอไม่ครบถ้วน');
    identity = verifyFirebaseToken_(request.idToken);
    enforceRateLimit_(identity, String(request.action));
    const data = dispatch_(String(request.action), request.payload || {}, identity, requestId);
    audit_(request.action, identity.uid, requestId, 'success', '');
    return jsonResponse_({ ok: true, data, requestId });
  } catch (error) {
    const code = error && error.code ? error.code : 'INTERNAL_ERROR';
    const message = error && error.code ? error.message : 'เกิดข้อผิดพลาดภายในระบบ กรุณาติดต่อผู้ดูแลระบบ';
    if (!error || !error.code) console.error('Unhandled API failure: ' + (error && error.stack ? String(error.stack).slice(0, 1000) : 'unknown')); 
    audit_('request', identity && identity.uid, requestId, 'error', code);
    return jsonResponse_({ ok: false, error: { code, message }, requestId });
  }
}
function dispatch_(action, payload, identity, requestId) {
  const writes = ['registration.submit','deliveries.create','deliveries.transition','deliveries.assign','deliveries.proofOfDelivery','deliveries.attachment.upload','admin.users.update','admin.users.linkLine','admin.departments.upsert','admin.settings.update','admin.seedSamples','notifications.send'];
  if (writes.includes(action)) {
    const profile = loadProfile_(identity);
    const settings = fsGet_('systemSettings/general') || {};
    if (settings.maintenanceMode === true && !isAdmin_(identity, profile)) throw apiError_('MAINTENANCE_MODE', 'ระบบอยู่ระหว่างปิดปรับปรุงชั่วคราว');
  }
  switch (action) {
    case 'auth.me': return { identity, profile: loadProfile_(identity) };
    case 'staff.lookup': return lookupStaff_(identity, payload);
    case 'registration.submit': return submitRegistration_(identity, payload);
    case 'deliveries.create': return createDeliveryApi_(identity, payload);
    case 'deliveries.transition': return transitionDeliveryApi_(identity, payload);
    case 'deliveries.assign': return assignDeliveryCourierApi_(identity, payload);
    case 'hub.couriers.list': return listAvailableCouriers_(identity);
    case 'deliveries.proofOfDelivery': return proofOfDeliveryApi_(identity, payload);
    case 'deliveries.proof.get': return getProofOfDeliveryApi_(identity, payload);
    case 'deliveries.attachment.upload': return uploadAttachmentApi_(identity, payload);
    case 'admin.users.list': return adminListUsers_(identity);
    case 'admin.users.update': return adminUpdateUser_(identity, payload);
    case 'admin.users.linkLine': return adminLinkLineUser_(identity, payload);
    case 'admin.seedSamples': return adminSeedSamples_(identity);
    case 'admin.departments.list': return adminListDepartments_(identity);
    case 'admin.departments.upsert': return adminUpsertDepartment_(identity, payload);
    case 'admin.settings.get': return adminGetSettings_(identity);
    case 'admin.settings.update': return adminUpdateSettings_(identity, payload);
    case 'reports.summary': return reportSummary_(identity, payload);
    case 'notifications.send': return sendNotificationApi_(identity, payload);
    default: throw apiError_('UNKNOWN_ACTION', 'ไม่รู้จักคำสั่ง API นี้');
  }
}
