import { callPrivateApi } from '../../services/appScriptApi';

export interface ProofOfDeliveryInput {
  deliveryId: string;
  recipientName: string;
  signatureDataUrl: string;
  remark?: string;
}

export interface ProofOfDeliveryResult {
  deliveryId: string;
  status: 'DELIVERED';
  signedAt: string;
  signatureFileId: string;
}

export function submitProofOfDelivery(input: ProofOfDeliveryInput) {
  if (!input.deliveryId || !input.recipientName.trim()) throw new Error('ข้อมูลผู้รับไม่ครบถ้วน');
  if (!/^data:image\/(png|jpeg);base64,/.test(input.signatureDataUrl)) throw new Error('รูปแบบลายเซ็นไม่ถูกต้อง');
  if (input.signatureDataUrl.length > 1_000_000) throw new Error('ลายเซ็นมีขนาดใหญ่เกินกำหนด');
  return callPrivateApi<ProofOfDeliveryResult>('deliveries.proofOfDelivery', input as unknown as Record<string, unknown>);
}

export interface ProofOfDeliveryView {
  found: boolean;
  recipientName?: string;
  signedAt?: string;
  dataUrl?: string;
}

export function getProofOfDelivery(deliveryId: string) {
  return callPrivateApi<ProofOfDeliveryView>('deliveries.proof.get', { deliveryId });
}
