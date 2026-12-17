import type { FieldVisitReport, VisitRecord } from '../types';
import {
  buildCustomerReportWorkbook,
  buildFieldVisitMatrixWorkbook,
  buildSingleVisitWorkbook,
  buildVisitsListWorkbook,
  finalizeA4WorkbookBytes,
  PageOrientation,
} from './excelSheetBuilders';
import { buildFieldVisitCsv } from './fieldVisitLogic';
import * as XLSX from 'xlsx';

function triggerWorkbookDownload(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function exportA4Workbook(
  wb: XLSX.WorkBook,
  orientations: PageOrientation[],
  filename: string,
  fitToHeight: Array<0 | 1> = []
) {
  const bytes = await finalizeA4WorkbookBytes(wb, orientations, fitToHeight);
  triggerWorkbookDownload(bytes, filename);
}

/**
 * تصدير تقرير زيارة واحدة محددة للزبون إلى ملف Excel بمقاسات صفحة واحدة A4
 */
export const exportSingleVisitToExcel = async (visit: VisitRecord) => {
  const wb = buildSingleVisitWorkbook(visit);
  const safeCustomerName = visit.customerName.replace(/[\\/:*?"<>|]/g, '_');
  await exportA4Workbook(
    wb,
    ['portrait'],
    `تقرير_زيارة_${safeCustomerName}_${visit.date}.xlsx`,
    [1]
  );
};

/**
 * تصدير تقرير الجرد الشامل للمحل في صفحة واحدة فقط بمقاسات ورقة A4
 */
export const exportCustomerReportToExcel = async (
  customerName: string,
  customerVisits: VisitRecord[]
) => {
  const wb = buildCustomerReportWorkbook(customerName, customerVisits);
  const safeName = customerName.replace(/[\\/:*?"<>|]/g, '_');
  await exportA4Workbook(
    wb,
    ['portrait'],
    `تقرير_الجرد_الشامل_${safeName}_A4.xlsx`,
    [1]
  );
};

/**
 * تصدير قائمة كافة الزيارات المصفاة إلى Excel بمقاسات ورقة A4
 */
export const exportVisitsToExcel = async (
  visits: VisitRecord[],
  fileName = 'تقرير_زيارات_وجرد_الزبائن'
) => {
  const wb = buildVisitsListWorkbook(visits);
  await exportA4Workbook(
    wb,
    ['landscape', 'landscape', 'portrait'],
    `${fileName}_${new Date().toISOString().split('T')[0]}.xlsx`,
    [0, 0, 0]
  );
};

/**
 * تصدير تقرير زيارة مدير المبيعات الميداني (المصفوفة + الملخص) إلى Excel A4
 */
export const exportFieldReportToExcel = async (report: FieldVisitReport) => {
  const wb = buildFieldVisitMatrixWorkbook(report);
  const safeProvince = report.province.replace(/[\\/:*?"<>|]/g, '_');
  const extraCount = Math.max(1, report.stores.length);
  const orientations: PageOrientation[] = [
    'landscape',
    ...Array.from({ length: extraCount }, () => 'portrait' as PageOrientation),
  ];
  const fitHeight: Array<0 | 1> = [
    0,
    ...Array.from({ length: extraCount }, () => 1 as const),
  ];
  await exportA4Workbook(
    wb,
    orientations,
    `تقرير_زيارة_ميداني_${safeProvince}_${report.date}.xlsx`,
    fitHeight
  );
};

/**
 * تصدير مصفوفة المحلات والأصناف بصيغة CSV متوافقة مع Excel العربي (UTF-8 BOM)
 */
export const exportFieldReportToCsv = (report: FieldVisitReport) => {
  const csv = buildFieldVisitCsv(report);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeProvince = report.province.replace(/[\\/:*?"<>|]/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `مصفوفة_الزيارة_الميدانية_${safeProvince}_${report.date}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
};
