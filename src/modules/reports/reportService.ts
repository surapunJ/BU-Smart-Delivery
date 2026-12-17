import { callPrivateApi } from '../../services/appScriptApi';

export interface DeliveryReport {
  total: number;
  byStatus: Record<string, number>;
  byDepartment: Array<{ department: string; count: number }>;
  period: { from: string; to: string };
  truncated?: boolean;
}

export function getDeliveryReport(from: string, to: string) {
  return callPrivateApi<DeliveryReport>('reports.summary', { from, to });
}

export function exportReportCsv(report: DeliveryReport): string {
  const rows = [
    ['รายการ', 'จำนวน'],
    ['ทั้งหมด', String(report.total)],
    ...Object.entries(report.byStatus).map(([status, count]) => [status, String(count)]),
    ...report.byDepartment.map((item) => [item.department, String(item.count)]),
  ];
  return '\uFEFF' + rows.map((row) => row.map((cell) => {
    let value = String(cell);
    if (/^[=+\-@]/.test(value)) value = "'" + value;
    return `"${value.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
}
