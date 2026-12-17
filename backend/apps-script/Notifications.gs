function sendNotificationApi_(identity, payload) {
  const profile = requireActive_(identity, ['Sender', 'Hub Staff', 'Delivery Staff', 'Recipient', 'System Admin']);
  const settings = fsGet_('systemSettings/general') || {};
  if (settings.notificationsEnabled !== true) return { queued: false, sent: false, channel: 'LINE', results: [], message: 'Notifications disabled by administrator' };
  const id = safeId_(payload.deliveryId);
  const delivery = fsGet_('deliveries/' + id);
  if (!delivery || !canAccessDelivery_(identity, profile, delivery)) throw apiError_('FORBIDDEN', 'ไม่มีสิทธิ์แจ้งเตือนรายการนี้');
  const eventName = String(payload.event || delivery.status || 'UPDATE').slice(0, 80);
  const targetUids = [delivery.senderUid, delivery.assignedCourierUid].filter(Boolean);
  if (delivery.recipientEmail) {
    const recipient = fsQueryEqual_('users', 'email', String(delivery.recipientEmail).toLowerCase())[0];
    if (recipient) targetUids.push(recipient.id);
  }
  const unique = Array.from(new Set(targetUids));
  const token = prop_('LINE_CHANNEL_ACCESS_TOKEN', false);
  const results = [];
  unique.forEach(uid => {
    const integration = fsGet_('userIntegrations/' + uid);
    const lineUserId = integration && integration.lineUserId;
    let status = !token ? 'PENDING_CONFIG' : 'PENDING_NO_LINE_ID';
    if (token && lineUserId) {
      const text = 'BU Smart Delivery\nTracking: ' + delivery.trackingNo + '\nสถานะ: ' + eventName;
      const response = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
        method: 'post', contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ to: lineUserId, messages: [{ type: 'text', text }] }), muteHttpExceptions: true
      });
      status = response.getResponseCode() >= 200 && response.getResponseCode() < 300 ? 'SENT' : 'FAILED';
    }
    const notificationId = randomId_();
    fsWrite_([{ path: 'notifications/' + notificationId, data: {
      deliveryId: id, channel: 'LINE', recipientUid: uid, status,
      event: eventName, createdAt: nowIso_()
    }, createOnly: true }]);
    results.push({ uid, status, notificationId });
  });
  return { queued: true, sent: results.some(r => r.status === 'SENT'), channel: 'LINE', results };
}
