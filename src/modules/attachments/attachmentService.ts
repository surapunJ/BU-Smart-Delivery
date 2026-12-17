import { callPrivateApi } from '../../services/appScriptApi';

export interface AttachmentResult { attachmentId: string; fileName: string; sizeBytes: number; access: 'PRIVATE'; }

export async function uploadDeliveryAttachment(deliveryId: string, file: File): Promise<AttachmentResult> {
  const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
  if (!allowed.includes(file.type)) throw new Error('รองรับเฉพาะไฟล์ PDF, PNG และ JPEG');
  if (file.size > 8 * 1024 * 1024) throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 8 MB');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
  return callPrivateApi<AttachmentResult>('deliveries.attachment.upload', { deliveryId, fileName: file.name, dataUrl });
}
