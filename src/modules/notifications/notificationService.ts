import { callPrivateApi } from '../../services/appScriptApi';

export interface NotificationResult {
  queued: boolean;
  sent: boolean;
  channel: 'LINE' | 'IN_APP';
  results?: Array<{ uid: string; status: string; notificationId: string }>;
  message?: string;
}

export function sendDeliveryNotification(deliveryId: string, event: string) {
  return callPrivateApi<NotificationResult>('notifications.send', { deliveryId, event });
}
