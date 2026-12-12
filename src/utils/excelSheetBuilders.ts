import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { FieldVisitReport, VisitRecord } from '../types';
import {
  computeFieldVisitKPIs,
  getMatrixCellKey,
  MATRIX_CELL_META,
  resolveStoreFieldReport,
} from './fieldVisitLogic';
import { buildCustomerInventoryDigest } from './visitLogic';

export type PageOrientation = 'portrait' | 'landscape';

/**
 * Compute comfortable column widths for an array-of-arrays sheet so Arabic headers
 * and values fit cleanly onto A4 print sheets without clipping.
 */
export function computeAutoColumnWidths(
  rows: Array<Array<string | number | undefined | null>>,
  minWidth = 8,
  maxWidth = 34
): Array<{ wch: number }> {
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const widths: number[] = Array(maxCols).fill(minWidth);

  rows.forEach((row, rowIdx) => {
    // Skip full-width merged section/banner rows when measuring column widths
    const nonEmptyCount = row.filter(
      (v) => v !== undefined && v !== null && v !== ''
    ).length;
    if (
      nonEmptyCount === 1 &&
      (rowIdx === 0 ||
        /^(أولاً|ثانياً|ثالثاً|رابعاً):/.test(String(row[0] || '')))
    ) {
      return;
    }

    row.forEach((cell, colIdx) => {
      if (cell === undefined || cell === null) return;
      const text = String(cell);
      const estimated = Math.ceil(text.length * 1.15) + 3;
      if (estimated > widths[colIdx]) {
        widths[colIdx] = Math.min(maxWidth, estimated);
      }
    });
  });

  return widths.map((wch) => ({ wch }));
}

function finalizeSheet(
  rows: Array<Array<string | number>>,
  merges: XLSX.Range[],
  orientation: PageOrientation,
  rowHeights?: Array<{ hpt: number }>
): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!views'] = [{ RTL: true }];
  ws['!cols'] = computeAutoColumnWidths(
    rows,
    8,
    orientation === 'portrait' ? 32 : 30
  );
  // Compact A4 page margins in inches
  ws['!margins'] = {
    left: 0.25,
    right: 0.25,
    top: 0.35,
    bottom: 0.35,
    header: 0.15,
    footer: 0.15,
  };

  if (merges.length > 0) {
    ws['!merges'] = merges;
  }

  if (rowHeights) {
    ws['!rows'] = rowHeights;
  }

  return ws;
}

/**
 * Post-process a SheetJS-generated .xlsx buffer so every worksheet has authentic
 * OOXML A4 paper size (paperSize="9"), fit-to-page scaling, and RTL view.
 */
export async function finalizeA4WorkbookBytes(
  wb: XLSX.WorkBook,
  sheetOrientations: PageOrientation[],
  sheetFitToHeight: Array<0 | 1> = []
): Promise<Uint8Array> {
  const rawBuffer = XLSX.write(wb, {
    type: 'array',
    bookType: 'xlsx',
  }) as ArrayBuffer;

  const zip = await JSZip.loadAsync(rawBuffer);

  for (let i = 0; i < wb.SheetNames.length; i += 1) {
    const sheetPath = `xl/worksheets/sheet${i + 1}.xml`;
    const file = zip.file(sheetPath);
    if (!file) continue;

    const orientation = sheetOrientations[i] || 'portrait';
    const fitToHeight = sheetFitToHeight[i] ?? 0;
    let xml = await file.async('string');

    // 1. Insert <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr> right after <worksheet ...>
    if (xml.includes('<sheetPr')) {
      xml = xml.replace(
        /<sheetPr([^>]*)>/,
        '<sheetPr$1><pageSetUpPr fitToPage="1"/>'
      );
    } else {
      xml = xml.replace(
        /(<worksheet[^>]*>)/,
        '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
      );
    }

    // 2. Ensure RTL direction on sheetView
    if (xml.includes('<sheetView ') && !xml.includes('rightToLeft=')) {
      xml = xml.replace('<sheetView ', '<sheetView rightToLeft="1" ');
    }

    // 3. Inject <pageSetup paperSize="9" .../> (9 = A4 in OOXML)
    const pageSetupTag = `<pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="${fitToHeight}"/>`;
    if (xml.includes('<pageSetup')) {
      xml = xml.replace(/<pageSetup[^>]*\/>/, pageSetupTag);
    } else if (/<pageMargins[^>]*\/>/.test(xml)) {
      xml = xml.replace(/(<pageMargins[^>]*\/>)/, `$1${pageSetupTag}`);
    } else {
      xml = xml.replace('</worksheet>', `${pageSetupTag}</worksheet>`);
    }

    zip.file(sheetPath, xml);
  }

  return zip.generateAsync({ type: 'uint8array' });
}

export function buildSingleVisitWorkbook(visit: VisitRecord): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const unavailableItems = visit.unavailableItems || [];

  const rows: Array<Array<string | number>> = [
    ['منطقة SDA — تقرير زيارة وجرد مخزون الزبون (A4)'],
    [],
    ['اسم المحل / الزبون', visit.customerName, 'نوع المحل', visit.storeType],
    ['المحافظة', visit.province, 'تاريخ الزيارة', visit.date],
    ['مدير المبيعات المسؤول', visit.managerName, 'صاحب المحل / المسؤول', visit.ownerName || '-'],
    ['رقم الهاتف', visit.phone || '-', 'الأصناف المتوفرة', `${visit.items.length} صنف`],
    ['إجمالي القطع المتوفرة', visit.totalItemsCount, 'الأصناف غير المتوفرة', `${unavailableItems.length} صنف`],
    [
      'إجمالي الوزن (كغم)',
      Number(visit.totalWeightKg.toFixed(2)),
      'إجمالي الوزن (طن)',
      Number((visit.totalWeightKg / 1000).toFixed(3)),
    ],
    ['ملاحظات الزيارة', visit.notes || 'لا توجد ملاحظات'],
    [],
    ['أولاً: الأصناف المتوفرة لدى المحل'],
    ['ت', 'صنف المنتج', 'اسم المنتج', 'القطع المتوفرة', 'بالكرتون', 'وزن القطعة (كغم)', 'إجمالي الوزن (كغم)'],
  ];

  const availableSectionRowIdx = 10;

  if (visit.items.length > 0) {
    visit.items.forEach((item, index) => {
      rows.push([
        index + 1,
        item.category,
        item.productName,
        item.qty,
        item.unitsPerCarton || '-',
        item.unitWeightKg,
        Number(item.totalWeightKg.toFixed(3)),
      ]);
    });
  } else {
    rows.push(['-', '-', 'لا توجد أصناف متوفرة مسجلة في هذه الزيارة', 0, '-', 0, 0]);
  }

  rows.push([
    '',
    'الإجمالي الكلي',
    `${visit.items.length} صنف`,
    visit.totalItemsCount,
    '-',
    '-',
    Number(visit.totalWeightKg.toFixed(2)),
  ]);

  rows.push([]);
  const unavailableSectionRowIdx = rows.length;
  rows.push(['ثانياً: الأصناف غير المتوفرة وأسباب عدم توفرها']);
  rows.push(['ت', 'صنف المنتج', 'اسم المنتج', 'السبب الذي جعل الصنف غير متوفر']);

  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
    { s: { r: availableSectionRowIdx, c: 0 }, e: { r: availableSectionRowIdx, c: 6 } },
    { s: { r: unavailableSectionRowIdx, c: 0 }, e: { r: unavailableSectionRowIdx, c: 6 } },
  ];

  if (unavailableItems.length > 0) {
    unavailableItems.forEach((u, index) => {
      const rowIdx = rows.length;
      rows.push([index + 1, u.category, u.productName || 'غير محدد (على مستوى الصنف)', u.reason]);
      merges.push({ s: { r: rowIdx, c: 3 }, e: { r: rowIdx, c: 6 } });
    });
  } else {
    const rowIdx = rows.length;
    rows.push(['-', '-', 'كافة الأصناف متوفرة ولا توجد نواقص مسجلة', '-']);
    merges.push({ s: { r: rowIdx, c: 3 }, e: { r: rowIdx, c: 6 } });
  }

  merges.push({
    s: { r: unavailableSectionRowIdx + 1, c: 3 },
    e: { r: unavailableSectionRowIdx + 1, c: 6 },
  });

  const ws = finalizeSheet(rows, merges, 'portrait', [{ hpt: 28 }]);
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير الزيارة');
  return wb;
}

/**
 * تقرير الجرد الشامل للمحل في ورقة إكسل واحدة (صفحة واحدة A4)
 * يتضمن: 1) تقرير الجرد الشامل للمحل، 2) ملخص الأصناف والفئات المتوفرة للمحل،
 * 3) الأصناف المتوفرة لدى المحل، 4) الأصناف غير المتوفرة وأسبابها لدى المحل.
 */
export function buildCustomerReportWorkbook(
  customerName: string,
  customerVisits: VisitRecord[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const digest = buildCustomerInventoryDigest(customerName, customerVisits);
  const latest = digest.latestVisit;
  const exportDate = new Date().toISOString().split('T')[0];

  const rows: Array<Array<string | number>> = [];
  const merges: XLSX.Range[] = [];

  // Title banner (row 0)
  rows.push([`منطقة SDA — تقرير الجرد الشامل للمحل: ${customerName} (صفحة واحدة A4)`]);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } });
  rows.push([]);

  // Section 1: تقرير الجرد الشامل للمحل
  const sec1Idx = rows.length;
  rows.push([`أولاً: تقرير الجرد الشامل للمحل: ${customerName}`]);
  merges.push({ s: { r: sec1Idx, c: 0 }, e: { r: sec1Idx, c: 7 } });

  rows.push([
    'اسم المحل / الزبون',
    customerName,
    'نوع المحل',
    latest?.storeType || '-',
    'المحافظة',
    latest?.province || '-',
    'تاريخ التصدير',
    exportDate,
  ]);
  rows.push([
    'مدير المبيعات المسؤول',
    latest?.managerName || '-',
    'اسم المسؤول',
    latest?.ownerName || '-',
    'رقم الهاتف',
    latest?.phone || '-',
    'تاريخ آخر زيارة',
    latest?.date || '-',
  ]);
  rows.push([
    'عدد الزيارات الموثقة',
    digest.visitsCount,
    'إجمالي القطع المتوفرة',
    digest.totalItemsCount,
    'الأصناف غير المتوفرة',
    digest.totalUnavailableCount,
    'إجمالي الوزن (كغم / طن)',
    `${Number(digest.totalWeightKg.toFixed(2))} كغم (${Number(digest.totalWeightTons.toFixed(3))} طن)`,
  ]);

  rows.push([]);

  // Section 2: ملخص الأصناف والفئات المتوفرة للمحل
  const sec2Idx = rows.length;
  rows.push([`ثانياً: ملخص الأصناف والفئات المتوفرة للمحل: ${customerName}`]);
  merges.push({ s: { r: sec2Idx, c: 0 }, e: { r: sec2Idx, c: 7 } });

  const catHeaderIdx = rows.length;
  rows.push([
    'ت',
    'صنف المنتج',
    'عدد البنود',
    'إجمالي القطع المتوفرة',
    'إجمالي الوزن (كغم)',
    'إجمالي الوزن (طن)',
    'نسبة الوزن (%)',
    '',
  ]);
  merges.push({ s: { r: catHeaderIdx, c: 6 }, e: { r: catHeaderIdx, c: 7 } });

  if (digest.categoryRows.length > 0) {
    digest.categoryRows.forEach((cat, idx) => {
      const rIdx = rows.length;
      rows.push([
        idx + 1,
        cat.category,
        cat.itemsCount,
        cat.qty,
        Number(cat.totalWeightKg.toFixed(2)),
        Number(cat.totalWeightTons.toFixed(3)),
        `${cat.weightSharePct}%`,
        '',
      ]);
      merges.push({ s: { r: rIdx, c: 6 }, e: { r: rIdx, c: 7 } });
    });
  } else {
    const rIdx = rows.length;
    rows.push(['-', 'لا توجد فئات مسجلة', 0, 0, 0, 0, '0%', '']);
    merges.push({ s: { r: rIdx, c: 6 }, e: { r: rIdx, c: 7 } });
  }

  const catTotalIdx = rows.length;
  rows.push([
    '',
    'الإجمالي الكلي للفئات',
    digest.availableRows.length,
    digest.totalItemsCount,
    Number(digest.totalWeightKg.toFixed(2)),
    Number(digest.totalWeightTons.toFixed(3)),
    '100%',
    '',
  ]);
  merges.push({ s: { r: catTotalIdx, c: 6 }, e: { r: catTotalIdx, c: 7 } });

  rows.push([]);

  // Section 3: الأصناف المتوفرة لدى المحل
  const sec3Idx = rows.length;
  rows.push([`ثالثاً: الأصناف المتوفرة لدى محل: ${customerName}`]);
  merges.push({ s: { r: sec3Idx, c: 0 }, e: { r: sec3Idx, c: 7 } });

  rows.push([
    'ت',
    'تاريخ الزيارة',
    'مدير المبيعات',
    'صنف المنتج',
    'اسم المنتج',
    'القطع المتوفرة',
    'وزن القطعة (كغم)',
    'إجمالي الوزن (كغم)',
  ]);

  if (digest.availableRows.length > 0) {
    digest.availableRows.forEach((item, idx) => {
      rows.push([
        idx + 1,
        item.visitDate,
        item.managerName,
        item.category,
        item.productName,
        item.qty,
        item.unitWeightKg,
        Number(item.totalWeightKg.toFixed(3)),
      ]);
    });
  } else {
    rows.push(['-', '-', '-', '-', 'لا توجد أصناف متوفرة مسجلة', 0, 0, 0]);
  }

  rows.push([
    '',
    'الإجمالي الكلي',
    '-',
    '-',
    `${digest.availableRows.length} بند`,
    digest.totalItemsCount,
    '-',
    Number(digest.totalWeightKg.toFixed(2)),
  ]);

  rows.push([]);

  // Section 4: الأصناف غير المتوفرة وأسبابها لدى المحل
  const sec4Idx = rows.length;
  rows.push([`رابعاً: الأصناف غير المتوفرة وأسبابها لدى محل: ${customerName}`]);
  merges.push({ s: { r: sec4Idx, c: 0 }, e: { r: sec4Idx, c: 7 } });

  const unavailHeaderIdx = rows.length;
  rows.push([
    'ت',
    'تاريخ الزيارة',
    'مدير المبيعات',
    'صنف المنتج',
    'اسم المنتج',
    'السبب الذي جعل الصنف غير متوفر',
    '',
    '',
  ]);
  merges.push({ s: { r: unavailHeaderIdx, c: 5 }, e: { r: unavailHeaderIdx, c: 7 } });

  if (digest.unavailableRows.length > 0) {
    digest.unavailableRows.forEach((u, idx) => {
      const rIdx = rows.length;
      rows.push([
        idx + 1,
        u.visitDate,
        u.managerName,
        u.category,
        u.productName || 'غير محدد (على مستوى الصنف)',
        u.reason,
        '',
        '',
      ]);
      merges.push({ s: { r: rIdx, c: 5 }, e: { r: rIdx, c: 7 } });
    });
  } else {
    const rIdx = rows.length;
    rows.push([
      '-',
      '-',
      '-',
      '-',
      'لا توجد أصناف غير متوفرة مسجلة',
      'كافة الأصناف متوفرة',
      '',
      '',
    ]);
    merges.push({ s: { r: rIdx, c: 5 }, e: { r: rIdx, c: 7 } });
  }

  const ws = finalizeSheet(rows, merges, 'portrait', [{ hpt: 26 }]);
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير الجرد الشامل للمحل');
  return wb;
}

export function buildVisitsListWorkbook(visits: VisitRecord[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const totalQty = visits.reduce((sum, v) => sum + v.totalItemsCount, 0);
  const totalWeightKg = visits.reduce((sum, v) => sum + v.totalWeightKg, 0);
  const totalUnavailable = visits.reduce(
    (sum, v) => sum + (v.unavailableItems?.length || 0),
    0
  );

  // Sheet 1: Visits Summary (A4 Landscape)
  const mainRows: Array<Array<string | number>> = [
    ['منطقة SDA — سجل الزيارات والجرد الميداني (A4)'],
    [],
    [
      'ت',
      'تاريخ الزيارة',
      'المحافظة',
      'اسم المحل / الزبون',
      'نوع المحل',
      'صاحب المحل',
      'رقم الهاتف',
      'مدير المبيعات',
      'الأصناف المتوفرة',
      'الأصناف غير المتوفرة',
      'إجمالي القطع',
      'إجمالي الوزن (كغم)',
      'إجمالي الوزن (طن)',
      'ملاحظات الزيارة',
    ],
  ];

  visits.forEach((v, idx) => {
    mainRows.push([
      idx + 1,
      v.date,
      v.province,
      v.customerName,
      v.storeType,
      v.ownerName || '-',
      v.phone || '-',
      v.managerName,
      v.items.length,
      v.unavailableItems?.length || 0,
      v.totalItemsCount,
      Number(v.totalWeightKg.toFixed(2)),
      Number((v.totalWeightKg / 1000).toFixed(3)),
      v.notes || '-',
    ]);
  });

  mainRows.push([
    '',
    'الإجمالي الكلي',
    '-',
    `${visits.length} زيارة`,
    '-',
    '-',
    '-',
    '-',
    visits.reduce((sum, v) => sum + v.items.length, 0),
    totalUnavailable,
    totalQty,
    Number(totalWeightKg.toFixed(2)),
    Number((totalWeightKg / 1000).toFixed(3)),
    '-',
  ]);

  const wsMain = finalizeSheet(
    mainRows,
    [{ s: { r: 0, c: 0 }, e: { r: 0, c: 13 } }],
    'landscape',
    [{ hpt: 28 }]
  );
  XLSX.utils.book_append_sheet(wb, wsMain, 'سجل الزيارات');

  // Sheet 2: Available Items (A4 Landscape)
  const itemRows: Array<Array<string | number>> = [
    ['تفاصيل الأصناف المتوفرة لكافة الزيارات'],
    [],
    ['تاريخ الزيارة', 'المحافظة', 'اسم الزبون', 'نوع المحل', 'مدير المبيعات', 'صنف المنتج', 'اسم المنتج', 'القطع المتوفرة', 'وزن القطعة (كغم)', 'إجمالي الوزن (كغم)'],
  ];

  visits.forEach((v) => {
    v.items.forEach((item) => {
      itemRows.push([
        v.date,
        v.province,
        v.customerName,
        v.storeType,
        v.managerName,
        item.category,
        item.productName,
        item.qty,
        item.unitWeightKg,
        Number(item.totalWeightKg.toFixed(3)),
      ]);
    });
  });

  const wsItems = finalizeSheet(
    itemRows,
    [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }],
    'landscape',
    [{ hpt: 28 }]
  );
  XLSX.utils.book_append_sheet(wb, wsItems, 'الأصناف المتوفرة');

  // Sheet 3: Unavailable Items & Reasons (A4 Portrait)
  const unavailRows: Array<Array<string | number>> = [
    ['الأصناف غير المتوفرة وأسباب عدم توفرها في الزيارات'],
    [],
    ['تاريخ الزيارة', 'المحافظة', 'اسم الزبون', 'مدير المبيعات', 'صنف المنتج', 'اسم المنتج', 'السبب الذي جعل الصنف غير متوفر'],
  ];

  visits.forEach((v) => {
    (v.unavailableItems || []).forEach((u) => {
      unavailRows.push([
        v.date,
        v.province,
        v.customerName,
        v.managerName,
        u.category,
        u.productName || 'غير محدد (على مستوى الصنف)',
        u.reason,
      ]);
    });
  });

  if (unavailRows.length === 3) {
    unavailRows.push(['-', '-', '-', '-', '-', 'لا توجد أصناف غير متوفرة مسجلة', '-']);
  }

  const wsUnavail = finalizeSheet(
    unavailRows,
    [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }],
    'portrait',
    [{ hpt: 28 }]
  );
  XLSX.utils.book_append_sheet(wb, wsUnavail, 'الأصناف غير المتوفرة وأسبابها');

  return wb;
}

/**
 * تصدير تقرير زيارة مدير المبيعات الميداني إلى Excel (ورقتان A4 RTL):
 * 1) مصفوفة المحلات والأصناف + ملاحظات المحلات (أفقي Landscape)
 * 2) ملخص المؤشرات والنشاطات والتهديدات والتوصيات (عمودي Portrait)
 */
export function buildFieldVisitMatrixWorkbook(report: FieldVisitReport): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const kpis = computeFieldVisitKPIs(report);
  const storeCount = Math.max(1, report.stores.length);
  const lastColIdx = 2 + storeCount;

  // Sheet 1: Store x Product Matrix (A4 Landscape)
  const matrixSheetRows: Array<Array<string | number>> = [
    [`منطقة SDA — مصفوفة تقرير الزيارة الميداني: ${report.title || 'تقرير جولة'}`],
    [],
    [
      'المحافظة',
      report.province,
      'المسار / المنطقة',
      report.routeName || '-',
    ],
    [
      'التاريخ',
      report.date,
      'مُعدّ التقرير',
      report.authorName,
    ],
    [
      'إجمالي المحلات المزورة',
      kpis.storesVisitedCount,
      'الطلبات / الفواتير',
      kpis.ordersOrInvoicesCount,
    ],
    [],
    ['ت', 'المنتج / الصنف', 'الفئة', ...(report.stores.length > 0 ? report.stores.map((s) => s.storeName) : ['لا توجد محلات مضافة'])],
  ];

  report.matrixRows.forEach((row, idx) => {
    const storeCells =
      report.stores.length > 0
        ? report.stores.map((store) => {
            const status = report.matrixCells[getMatrixCellKey(row.id, store.id)];
            if (!status) return '-';
            const meta = MATRIX_CELL_META[status];
            return `${meta.symbol} (${meta.shortLabel})`;
          })
        : ['-'];

    matrixSheetRows.push([idx + 1, row.productName, row.category, ...storeCells]);
  });

  if (report.stores.length > 0) {
    matrixSheetRows.push([
      '',
      'حالة المتابعة والطلب',
      '-',
      ...report.stores.map((s) => {
        const flags: string[] = [];
        if (s.hasOrderOrInvoice) flags.push('طلب/فاتورة');
        if (s.isReactivated) flags.push('إعادة تفعيل');
        if (s.hasReturnsOrCompetition) flags.push('ملاحظة/منافسة');
        return flags.length > 0 ? flags.join(' · ') : 'متابعة اعتيادية';
      }),
    ]);

    matrixSheetRows.push([
      '',
      'ملاحظات المحل السريعة',
      '-',
      ...report.stores.map((s) => s.note.trim() || '-'),
    ]);
  }

  const wsMatrix = finalizeSheet(
    matrixSheetRows,
    [{ s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } }],
    'landscape',
    [{ hpt: 28 }]
  );
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'مصفوفة المحلات والأصناف');

  // Sheet 2+: Dedicated Sheet for Each Store (A4 Portrait)
  const usedNames = new Set<string>(['مصفوفة المحلات والأصناف']);
  const makeUniqueSheetName = (raw: string, idx: number): string => {
    const cleaned = raw.replace(/[\\/*?:[\]]/g, ' ').trim() || `محل ${idx + 1}`;
    let candidate = cleaned.slice(0, 31);
    let suffix = 2;
    while (usedNames.has(candidate)) {
      const tag = ` (${suffix})`;
      candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
      suffix += 1;
    }
    usedNames.add(candidate);
    return candidate;
  };

  if (report.stores.length > 0) {
    report.stores.forEach((store, storeIdx) => {
      const resolved = resolveStoreFieldReport(report, store);
      const sRows: Array<Array<string | number>> = [
        [`تقرير زيارة المحل المنفصل (${storeIdx + 1} من ${report.stores.length}): ${store.storeName}`],
        [],
        ['اسم المحل / الزبون', store.storeName, 'تاريخ الزيارة', resolved.visitDate],
        ['نوع المحل', resolved.storeType, 'المحافظة', report.province],
        ['صاحب المحل / المسؤول', resolved.ownerName || '-', 'رقم الهاتف', resolved.phone || '-'],
        ['مدير المبيعات', report.authorName, 'المسار / المنطقة', report.routeName || '-'],
        ['ملاحظة المحل', store.note.trim() || '-', 'تقرير الجولة', report.title || '-'],
        [],
      ];
      const sMerges: XLSX.Range[] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];

      const appendBullets = (secTitle: string, items: string[]) => {
        const secRowIdx = sRows.length;
        sRows.push([secTitle]);
        sMerges.push({ s: { r: secRowIdx, c: 0 }, e: { r: secRowIdx, c: 5 } });

        if (items.length === 0) {
          const rIdx = sRows.length;
          sRows.push(['-', 'لا توجد نقاط مسجلة لهذا المحل', '', '', '', '']);
          sMerges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 5 } });
        } else {
          items.forEach((text, i) => {
            const rIdx = sRows.length;
            sRows.push([i + 1, text, '', '', '', '']);
            sMerges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 5 } });
          });
        }
        sRows.push([]);
      };

      appendBullets('أولاً: ملخص النشاطات وأبرز الإنجازات', resolved.activities);
      appendBullets('ثانياً: التهديدات والمنافسة في السوق', resolved.threats);
      appendBullets('ثالثاً: التوصيات والمقترحات التنفيذية', resolved.recommendations);

      // Available Items
      const avHeaderRow = sRows.length;
      sRows.push([`رابعاً: الأصناف المتوفرة عند الزبون (${store.storeName})`]);
      sMerges.push({ s: { r: avHeaderRow, c: 0 }, e: { r: avHeaderRow, c: 5 } });
      sRows.push(['ت', 'صنف المنتج', 'اسم المنتج', 'القطع المتوفرة', 'وزن القطعة (كغم)', 'إجمالي الوزن (كغم)']);

      if (resolved.availableItems.length > 0) {
        resolved.availableItems.forEach((item, idx) => {
          sRows.push([
            idx + 1,
            item.category,
            item.productName,
            item.qty,
            item.unitWeightKg,
            Number(item.totalWeightKg.toFixed(3)),
          ]);
        });
      } else {
        sRows.push(['-', '-', 'لا توجد أصناف متوفرة مسجلة لهذا المحل', 0, 0, 0]);
      }
      sRows.push([
        '',
        'الإجمالي الكلي',
        `${resolved.availableItems.length} صنف`,
        resolved.totalAvailableQty,
        '-',
        Number(resolved.totalAvailableWeightKg.toFixed(2)),
      ]);
      sRows.push([]);

      // Unavailable Items
      const unHeaderRow = sRows.length;
      sRows.push([`خامساً: الأصناف غير المتوفرة في المحل وأسباب عدم توفرها`]);
      sMerges.push({ s: { r: unHeaderRow, c: 0 }, e: { r: unHeaderRow, c: 5 } });
      const unColRow = sRows.length;
      sRows.push(['ت', 'اسم المنتج', '', 'السبب الذي جعل الصنف غير متوفر', '', '']);
      sMerges.push({ s: { r: unColRow, c: 1 }, e: { r: unColRow, c: 2 } });
      sMerges.push({ s: { r: unColRow, c: 3 }, e: { r: unColRow, c: 5 } });

      if (resolved.unavailableItems.length > 0) {
        resolved.unavailableItems.forEach((u, idx) => {
          const rIdx = sRows.length;
          sRows.push([idx + 1, u.productName || 'صنف غير متوفر', '', u.reason, '', '']);
          sMerges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 2 } });
          sMerges.push({ s: { r: rIdx, c: 3 }, e: { r: rIdx, c: 5 } });
        });
      } else {
        const rIdx = sRows.length;
        sRows.push(['-', 'لا توجد نواقص مسجلة لهذا المحل', '', '-', '', '']);
        sMerges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 2 } });
        sMerges.push({ s: { r: rIdx, c: 3 }, e: { r: rIdx, c: 5 } });
      }

      const wsStore = finalizeSheet(sRows, sMerges, 'portrait', [{ hpt: 28 }]);
      XLSX.utils.book_append_sheet(wb, wsStore, makeUniqueSheetName(store.storeName, storeIdx));
    });
  } else {
    // Summary sheet when no stores added yet
    const summaryRows: Array<Array<string | number>> = [
      [`منطقة SDA — ملخص تقرير زيارة مدير المبيعات الميداني (${report.province})`],
      [],
      ['عنوان التقرير', report.title || '-', 'التاريخ', report.date],
      ['المحافظة', report.province, 'المسار / المنطقة', report.routeName || '-'],
      ['مُعدّ التقرير', report.authorName, 'المحلات المزورة', kpis.storesVisitedCount],
    ];
    const wsSummary = finalizeSheet(
      summaryRows,
      [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }],
      'portrait',
      [{ hpt: 28 }]
    );
    XLSX.utils.book_append_sheet(wb, wsSummary, 'الملخص');
  }

  return wb;
}
