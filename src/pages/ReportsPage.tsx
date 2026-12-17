import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { getDeliveryReport, exportReportCsv, DeliveryReport } from '../modules/reports/reportService';
import { GlassButton } from '../components/ui/GlassButton';
import { DemoNotice } from '../components/ui/StatusBadge';
import { EmptyState, LoadingSkeleton } from '../components/ui/ViewStates';

function isoDate(date: Date) { return date.toISOString().slice(0, 10); }
export function ReportsPage({ isAdmin }: { isAdmin: boolean }) {
  const [from, setFrom] = useState(isoDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(isoDate(new Date()));
  const [report, setReport] = useState<DeliveryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try { setReport(await getDeliveryReport(from, to)); }
    catch (e) { setError(e instanceof Error ? e.message : 'ไม่สามารถโหลดรายงาน'); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin]);
  const download = () => {
    if (!report) return;
    const blob = new Blob([exportReportCsv(report)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = `BU-Smart-Delivery-${from}-${to}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  if (!isAdmin) return <div className="glass-surface rounded-3xl p-8 text-center"><ShieldAlert className="w-8 h-8 mx-auto text-amber-500"/><h2 className="mt-3 font-semibold">จำกัดสิทธิ์รายงาน</h2><p className="mt-1 text-sm text-slate-500">รายงานภาพรวมเข้าถึงได้เฉพาะ System Admin</p></div>;
  return <div className="space-y-5">
    <DemoNotice tone="emerald" title="รายงานจากข้อมูลระบบ (Live API)" description="ข้อมูลสรุปถูกประมวลผลฝั่ง Backend และจำกัดการเข้าถึงสำหรับผู้ดูแลระบบเท่านั้น" />
    <section className="glass-surface rounded-3xl p-4 flex flex-wrap items-end gap-3">
      <label className="text-xs text-slate-600">ตั้งแต่<input type="date" value={from} onChange={e=>setFrom(e.target.value)} className="mt-1 block rounded-xl border border-slate-200 bg-white p-2"/></label>
      <label className="text-xs text-slate-600">ถึง<input type="date" value={to} onChange={e=>setTo(e.target.value)} className="mt-1 block rounded-xl border border-slate-200 bg-white p-2"/></label>
      <GlassButton variant="blue" onClick={load} disabled={loading} icon={<RefreshCw className="w-4 h-4"/>}>ประมวลผล</GlassButton>
      <GlassButton variant="secondary" onClick={download} disabled={!report} icon={<Download className="w-4 h-4"/>}>ส่งออก CSV</GlassButton>
    </section>
    {loading ? <LoadingSkeleton rows={4}/> : error ? <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p> : !report ? <EmptyState title="ยังไม่มีรายงาน" description="เลือกช่วงวันที่แล้วกดประมวลผล"/> : <>
      {report.truncated && <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">รายงานถูกจำกัดจำนวนข้อมูลสูงสุด 5,000 รายการ โปรดแบ่งช่วงวันที่ให้สั้นลงเพื่อความครบถ้วน</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="glass-surface rounded-2xl p-5"><p className="text-xs text-slate-500">จำนวนรายการทั้งหมด</p><p className="text-3xl font-bold mt-2">{report.total.toLocaleString('th-TH')}</p></div>{Object.entries(report.byStatus).slice(0,2).map(([k,v])=><div key={k} className="glass-surface rounded-2xl p-5"><p className="text-xs text-slate-500">{k}</p><p className="text-3xl font-bold mt-2">{v.toLocaleString('th-TH')}</p></div>)}</div>
      <div className="glass-surface rounded-3xl p-5"><h3 className="font-semibold mb-3">ปริมาณงานตามหน่วยงานปลายทาง</h3>{report.byDepartment.length===0?<EmptyState title="ไม่มีข้อมูลในช่วงวันที่นี้" description="ลองเลือกช่วงวันที่อื่นแล้วกดประมวลผลใหม่อีกครั้ง"/>:<div className="space-y-3">{report.byDepartment.map(item=><div key={item.department}><div className="flex justify-between text-sm"><span>{item.department}</span><strong>{item.count}</strong></div><div className="mt-1 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-blue-500" style={{width:`${Math.max(2, item.count/Math.max(1,report.total)*100)}%`}}/></div></div>)}</div>}</div>
    </>}
  </div>;
}
