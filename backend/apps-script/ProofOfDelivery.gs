function proofOfDeliveryApi_(identity, payload) {
  const profile = requireActive_(identity, ['Recipient', 'Sender', 'Hub Staff', 'Delivery Staff', 'System Admin']);
  const id = safeId_(payload.deliveryId);
  const deliveryDoc = fsGetDoc_('deliveries/' + id);
  const delivery = deliveryDoc && deliveryDoc.data;
  if (!delivery) throw apiError_('NOT_FOUND', 'ไม่พบรายการจัดส่ง');
  if (String(delivery.recipientEmail || '').toLowerCase() !== identity.email) throw apiError_('RECIPIENT_MISMATCH', 'บัญชีนี้ไม่ใช่อีเมลผู้รับที่ระบุในรายการ');
  if (delivery.status !== 'OUT_FOR_DELIVERY') throw apiError_('INVALID_DELIVERY_STATE', 'รายการต้องอยู่ระหว่างนำส่งก่อนยืนยันรับ');
  const recipientName = String(payload.recipientName || '').trim();
  if (!recipientName || recipientName.toLowerCase() !== String(delivery.recipientName || '').trim().toLowerCase()) throw apiError_('RECIPIENT_NAME_MISMATCH', 'ชื่อผู้ยืนยันรับไม่ตรงกับข้อมูลผู้รับ');
  const dataUrl = String(payload.signatureDataUrl || '');
  const match = dataUrl.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw apiError_('INVALID_SIGNATURE', 'กรุณาลงลายเซ็นก่อนยืนยันรับ');
  const bytes = Utilities.base64Decode(match[2]);
  if (bytes.length > CFG.MAX_SIGNATURE_BYTES) throw apiError_('SIGNATURE_TOO_LARGE', 'ไฟล์ลายเซ็นมีขนาดใหญ่เกินกำหนด');
  const folder = DriveApp.getFolderById(prop_('PRIVATE_DRIVE_FOLDER_ID', true));
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/' + match[1], 'POD-' + delivery.trackingNo + (match[1] === 'png' ? '.png' : '.jpg')));
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  const stamp = nowIso_();
  const proofId = randomId_();
  const eventId = randomId_();
  try {
    fsWrite_([
      { path: 'deliveries/' + id, data: { status: 'DELIVERED', updatedAt: stamp }, updateMask: ['status', 'updatedAt'], precondition: deliveryDoc.updateTime },
      { path: 'deliveries/' + id + '/deliverySignatures/' + proofId, data: {
        deliveryId: id, recipientUid: identity.uid, recipientEmail: identity.email,
        recipientName, signatureFileId: file.getId(), signedAt: stamp,
        remark: String(payload.remark || '').slice(0, 300)
      }, createOnly: true },
      { path: 'deliveries/' + id + '/events/' + eventId, data: {
        state: 'DELIVERED', title: 'ผู้รับยืนยันรับรายการเรียบร้อยแล้ว',
        actorUid: identity.uid, actorName: profile.name, actorRole: profile.role,
        location: delivery.destinationDepartment, remark: 'บันทึกหลักฐานการรับมอบแล้ว', createdAt: stamp
      }, createOnly: true }
    ]);
  } catch (error) {
    try { file.setTrashed(true); } catch (cleanupError) { console.warn('POD signature cleanup failed'); }
    throw error;
  }
  try { sendNotificationApi_(identity, { deliveryId: id, event: 'DELIVERED' }); } catch (notificationError) { console.warn('POD notification failed: ' + (notificationError.code || 'ERROR')); }
  return { deliveryId: id, status: 'DELIVERED', signedAt: stamp, signatureFileId: file.getId() };
}

function getProofOfDeliveryApi_(identity, payload) {
  const profile = requireActive_(identity, ['Sender', 'Hub Staff', 'Delivery Staff', 'Recipient', 'System Admin']);
  const id = safeId_(payload.deliveryId);
  const delivery = fsGet_('deliveries/' + id);
  if (!delivery || !canAccessDelivery_(identity, profile, delivery)) throw apiError_('FORBIDDEN', 'ไม่มีสิทธิ์ดูหลักฐานการรับมอบ');
  const proofs = fsList_('deliveries/' + id + '/deliverySignatures', 5);
  if (!proofs.length) return { found: false };
  const proof = proofs[proofs.length - 1].data;
  const file = DriveApp.getFileById(String(proof.signatureFileId));
  const blob = file.getBlob();
  return { found: true, recipientName: proof.recipientName, signedAt: proof.signedAt, dataUrl: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}
