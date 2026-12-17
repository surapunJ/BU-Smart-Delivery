function reportSummary_(identity, payload) {
  const actor = loadProfile_(identity); requireAdmin_(identity, actor);
  const from = payload.from ? new Date(payload.from) : new Date(Date.now() - 30 * 86400000);
  const to = payload.to ? new Date(payload.to) : new Date();
  if (payload.to && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.to))) to.setHours(23, 59, 59, 999);
  if (isNaN(from.getTime()) || isNaN(to.getTime()) || from > to || (to - from) > 366 * 86400000) throw apiError_('INVALID_PERIOD', 'ช่วงวันที่ไม่ถูกต้องหรือยาวเกิน 366 วัน');
  const listing = fsListAll_('deliveries', 5000);
  const rows = listing.rows;
  const byStatus = {}; const byDepartment = {};
  let total = 0;
  rows.forEach(row => {
    const data = row.data;
    const created = new Date(data.createdAt || 0);
    if (created < from || created > to) return;
    total++;
    const status = String(data.status || 'UNKNOWN');
    byStatus[status] = (byStatus[status] || 0) + 1;
    const dept = String(data.destinationDepartment || 'ไม่ระบุหน่วยงาน');
    byDepartment[dept] = (byDepartment[dept] || 0) + 1;
  });
  return {
    total, byStatus,
    byDepartment: Object.keys(byDepartment).map(department => ({ department, count: byDepartment[department] })).sort((a, b) => b.count - a.count),
    period: { from: from.toISOString(), to: to.toISOString() },
    truncated: listing.truncated
  };
}
