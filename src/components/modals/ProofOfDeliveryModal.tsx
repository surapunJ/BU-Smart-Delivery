import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, ShieldCheck } from 'lucide-react';
import { DeliveryRecord } from '../../types/delivery';
import { submitProofOfDelivery } from '../../modules/proof/proofOfDelivery';
import { GlassButton } from '../ui/GlassButton';
import { ModalDialog } from '../ui/ModalDialog';

interface Props {
  delivery: DeliveryRecord | null;
  open: boolean;
  onClose: () => void;
  onCompleted: () => void;
}

export function ProofOfDeliveryModal({ delivery, open, onClose, onCompleted }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [recipientName, setRecipientName] = useState('');
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    setRecipientName(delivery?.recipientName || '');
    setRemark('');
    setError('');
  }, [open, delivery]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (canvas.width / rect.width), y: (event.clientY - rect.top) * (canvas.height / rect.height) };
  };
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    canvas.setPointerCapture(event.pointerId);
    const p = point(event);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); drawing.current = true;
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const p = point(event); ctx.lineTo(p.x, p.y); ctx.stroke();
  };
  const onPointerUp = () => { drawing.current = false; };
  const clear = () => {
    const canvas = canvasRef.current; const ctx = canvas?.getContext('2d');
    if (canvas && ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!delivery || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const hasInk = Array.from(pixels).some((value, index) => index % 4 === 3 && value > 0 && (pixels[index - 1] < 245 || pixels[index - 2] < 245 || pixels[index - 3] < 245));
    if (!hasInk) { setError('กรุณาลงลายเซ็นก่อนยืนยันรับ'); return; }
    setBusy(true); setError('');
    try {
      await submitProofOfDelivery({ deliveryId: delivery.id, recipientName, signatureDataUrl: canvas.toDataURL('image/png'), remark });
      onCompleted(); onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกหลักฐานการรับได้');
    } finally { setBusy(false); }
  };

  return (
    <ModalDialog open={open} onClose={busy ? () => undefined : onClose} title="ยืนยันรับรายการจัดส่ง" subtitle={delivery ? `Tracking: ${delivery.trackingNo}` : ''} maxWidthClass="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 flex gap-2.5 text-xs text-emerald-900">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <p>ระบบจะตรวจสอบอีเมลผู้รับที่ยืนยันตัวตนแล้วก่อนบันทึกสถานะ DELIVERED และจัดเก็บลายเซ็นไว้ใน Google Drive แบบไม่เปิดสาธารณะ</p>
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">ชื่อผู้รับ</span>
          <input value={recipientName} onChange={e => setRecipientName(e.target.value)} required maxLength={100} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />
        </label>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-2"><PenTool className="w-4 h-4" /> ลายเซ็นผู้รับ</span>
            <button type="button" onClick={clear} className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"><Eraser className="w-3.5 h-3.5" /> ล้างลายเซ็น</button>
          </div>
          <canvas ref={canvasRef} width={600} height={220} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} className="w-full h-44 rounded-xl border border-dashed border-slate-300 bg-white touch-none cursor-crosshair" aria-label="พื้นที่ลงลายเซ็น" />
          <p className="text-[11px] text-slate-400">ใช้นิ้ว เมาส์ หรือปากกา Stylus ลงลายเซ็นในกรอบ</p>
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">หมายเหตุ (ถ้ามี)</span>
          <textarea value={remark} onChange={e => setRemark(e.target.value)} maxLength={300} rows={2} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />
        </label>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <GlassButton variant="secondary" onClick={onClose} disabled={busy}>ยกเลิก</GlassButton>
          <GlassButton type="submit" variant="blue" disabled={busy}>{busy ? 'กำลังบันทึกหลักฐาน…' : 'ยืนยันรับและบันทึกลายเซ็น'}</GlassButton>
        </div>
      </form>
    </ModalDialog>
  );
}
