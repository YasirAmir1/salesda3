import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import type { FieldVisitReport, VisitRecord } from '../types';
import {
  buildCustomerReportWorkbook,
  buildFieldVisitMatrixWorkbook,
  buildSingleVisitWorkbook,
  buildVisitsListWorkbook,
  computeAutoColumnWidths,
  finalizeA4WorkbookBytes,
} from './excelSheetBuilders';

const sampleVisit: VisitRecord = {
  id: 'v-test-1',
  customerName: 'أسواق النهرين الكبرى',
  ownerName: 'أبو علي',
  phone: '07701234567',
  storeType: 'مول',
  province: 'تكريت',
  managerId: 'user-mgr-tikrit',
  managerName: 'عمر التكريتي',
  date: '2026-12-09',
  timestamp: '2026-12-09T10:30:00.000Z',
  createdAt: '2026-12-09T10:30:00.000Z',
  items: [
    {
      productId: 'p1',
      productName: 'قشطة ذهبية 90 غم',
      category: 'قشطة',
      qty: 100,
      unitWeightKg: 0.09,
      totalWeightKg: 9,
      unitsPerCarton: 40,
    },
    {
      productId: 'p2',
      productName: 'حليب 1 لتر',
      category: 'حليب بطل',
      qty: 50,
      unitWeightKg: 1,
      totalWeightKg: 50,
      unitsPerCarton: 12,
    },
  ],
  unavailableItems: [
    {
      productId: 'p3',
      productName: 'دانيت شوكولاتة 100 غم',
      category: 'دانيت',
      reason: 'نفاد الكمية من المخزن الفرعي للمحل',
    },
  ],
  totalWeightKg: 59,
  totalItemsCount: 150,
  notes: 'جرد ممتاز ومنظم',
};

test('buildSingleVisitWorkbook includes shop details, available items, and unavailable items with reasons', () => {
  const wb = buildSingleVisitWorkbook(sampleVisit);
  assert.deepEqual(wb.SheetNames, ['تقرير الزيارة']);
  const ws = wb.Sheets['تقرير الزيارة'];
  assert.equal(ws['!views']?.[0]?.RTL, true);
  assert.ok((ws['!cols']?.length ?? 0) >= 7);
  assert.ok((ws['!merges']?.length ?? 0) >= 3);

  // Totals row at row 15 (0-indexed 14): banner(1), empty(2), meta(3..9), empty(10), section(11), header(12), item1(13), item2(14), totals(15)
  assert.equal(ws['D15']?.v, 150);
  assert.equal(ws['G15']?.v, 59);

  // Unavailable items section starts at row 17 (empty=16, title=17, header=18, row=19)
  assert.equal(ws['C19']?.v, 'دانيت شوكولاتة 100 غم');
  assert.equal(ws['D19']?.v, 'نفاد الكمية من المخزن الفرعي للمحل');
});

test('buildCustomerReportWorkbook consolidates all 4 sections into a single RTL Excel sheet', async () => {
  const wb = buildCustomerReportWorkbook('أسواق النهرين الكبرى', [sampleVisit]);
  assert.deepEqual(wb.SheetNames, ['تقرير الجرد الشامل للمحل']);

  const ws = wb.Sheets['تقرير الجرد الشامل للمحل'];
  assert.equal(ws['!views']?.[0]?.RTL, true);
  assert.ok((ws['!cols']?.length ?? 0) === 8);

  const sheetValues = Object.values(ws)
    .map((cell) => (cell && typeof cell === 'object' && 'v' in cell ? String(cell.v) : ''))
    .filter(Boolean);

  // Assert all 4 sections exist on the single sheet
  assert.ok(sheetValues.some((v) => v.includes('أولاً: تقرير الجرد الشامل للمحل')));
  assert.ok(sheetValues.some((v) => v.includes('ثانياً: ملخص الأصناف والفئات المتوفرة للمحل')));
  assert.ok(sheetValues.some((v) => v.includes('ثالثاً: الأصناف المتوفرة لدى محل')));
  assert.ok(sheetValues.some((v) => v.includes('رابعاً: الأصناف غير المتوفرة وأسبابها لدى محل')));

  // Assert actual item data & unavailable reason exist on the same sheet
  assert.ok(sheetValues.includes('قشطة ذهبية 90 غم'));
  assert.ok(sheetValues.includes('دانيت شوكولاتة 100 غم'));
  assert.ok(sheetValues.includes('نفاد الكمية من المخزن الفرعي للمحل'));

  const bytes = await finalizeA4WorkbookBytes(wb, ['portrait'], [1]);
  const zip = await JSZip.loadAsync(bytes);
  const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
  assert.ok(sheetXml);
  assert.ok(sheetXml.includes('paperSize="9"'));
  assert.ok(sheetXml.includes('fitToWidth="1"'));
  assert.ok(sheetXml.includes('fitToHeight="1"'));
  assert.ok(sheetXml.includes('rightToLeft="1"'));
});

test('buildVisitsListWorkbook includes available and unavailable sheets with RTL views', () => {
  const wb = buildVisitsListWorkbook([sampleVisit]);
  assert.deepEqual(wb.SheetNames, [
    'سجل الزيارات',
    'الأصناف المتوفرة',
    'الأصناف غير المتوفرة وأسبابها',
  ]);
  for (const name of wb.SheetNames) {
    assert.equal(wb.Sheets[name]['!views']?.[0]?.RTL, true);
  }
  const unavailWs = wb.Sheets['الأصناف غير المتوفرة وأسبابها'];
  assert.equal(unavailWs['F4']?.v, 'دانيت شوكولاتة 100 غم');
  assert.equal(unavailWs['G4']?.v, 'نفاد الكمية من المخزن الفرعي للمحل');
});

test('finalizeA4WorkbookBytes injects OOXML A4 paperSize=9, fitToPage, fitToWidth, and rightToLeft', async () => {
  const wb = buildSingleVisitWorkbook(sampleVisit);
  const bytes = await finalizeA4WorkbookBytes(wb, ['portrait'], [1]);
  const zip = await JSZip.loadAsync(bytes);
  const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');

  assert.ok(sheetXml, 'sheet1.xml must exist');
  assert.ok(sheetXml.includes('paperSize="9"'), 'OOXML A4 paperSize=9 must be present');
  assert.ok(sheetXml.includes('orientation="portrait"'), 'portrait orientation must be set');
  assert.ok(sheetXml.includes('fitToPage="1"'), 'fitToPage=1 must be present');
  assert.ok(sheetXml.includes('fitToWidth="1"'), 'fitToWidth=1 must be present');
  assert.ok(sheetXml.includes('fitToHeight="1"'), 'fitToHeight=1 must be present');
  assert.ok(sheetXml.includes('rightToLeft="1"'), 'RTL sheetView must be enabled');
});

test('computeAutoColumnWidths expands widths for long Arabic strings within bounds', () => {
  const widths = computeAutoColumnWidths([
    ['عنوان مدمج طويل جداً لا يجب أن يوسع العمود الأول وحده'],
    ['ثالثاً: الأصناف المتوفرة لدى محل طويل جداً لا يجب أن يوسع العمود الأول'],
    ['ت', 'اسم المحل / الزبون الطويل نسبياً', '10'],
  ]);
  assert.ok(widths[0].wch >= 8 && widths[0].wch <= 34);
  assert.ok(widths[1].wch > widths[0].wch);
});

test('buildFieldVisitMatrixWorkbook builds RTL A4 matrix and separate per-store sheets', async () => {
  const report: FieldVisitReport = {
    id: 'fvr-xl-1',
    title: 'تقرير جولة حي القادسية',
    province: 'تكريت',
    routeName: 'شارع الأطباء',
    date: '2026-12-09',
    authorId: 'user-mgr-tikrit',
    authorName: 'محمد ذياب',
    reportedStoreCount: 2,
    useAutoStoreCount: true,
    activities: ['إعادة تفعيل زبون متوقف'],
    threats: ['منافسة سعرية في القشطة'],
    recommendations: ['تجهيز عرض 12+1'],
    stores: [
      {
        id: 's1',
        storeName: 'ماركت البشير',
        note: 'فاتورة نقدية',
        hasOrderOrInvoice: true,
        isReactivated: true,
        hasReturnsOrCompetition: false,
        visitDate: '2026-12-09',
        storeType: 'جملة',
        activities: ['نشاط خاص بالبشير'],
        threats: ['تهديد خاص بالبشير'],
        recommendations: ['توصية خاصة بالبشير'],
        availableItems: [
          {
            productId: 'p1',
            productName: 'قشطة ذهبية 90 غم',
            category: 'قشطة',
            qty: 20,
            unitWeightKg: 0.09,
            totalWeightKg: 1.8,
            unitsPerCarton: 40,
          },
        ],
        unavailableItems: [
          {
            productId: 'p2',
            productName: 'جبن ويلي 200 غم',
            category: 'جبن ويلي',
            reason: 'نفاد الكمية من المخزن الفرعي للمحل',
          },
        ],
      },
      {
        id: 's2',
        storeName: 'أسواق دجلة',
        note: 'منافسة على القشطة',
        hasOrderOrInvoice: false,
        isReactivated: false,
        hasReturnsOrCompetition: true,
      },
    ],
    matrixRows: [
      { id: 'r1', productName: 'قشطة', category: 'قشطة' },
      { id: 'r2', productName: 'جبن 1', category: 'جبن 1' },
    ],
    matrixCells: {
      'r1__s1': 'ordered',
      'r1__s2': 'shortage',
      'r2__s1': 'available',
    },
    photos: [],
    createdAt: '2026-12-09T10:00:00Z',
    updatedAt: '2026-12-09T10:00:00Z',
  };

  const wb = buildFieldVisitMatrixWorkbook(report);
  assert.deepEqual(wb.SheetNames, [
    'مصفوفة المحلات والأصناف',
    'ماركت البشير',
    'أسواق دجلة',
  ]);
  for (const name of wb.SheetNames) {
    assert.equal(wb.Sheets[name]['!views']?.[0]?.RTL, true);
  }

  const store1Values = Object.values(wb.Sheets['ماركت البشير'])
    .map((c) => (c && typeof c === 'object' && 'v' in c ? String(c.v) : ''))
    .filter(Boolean);
  assert.ok(store1Values.includes('نشاط خاص بالبشير'));
  assert.ok(store1Values.includes('قشطة ذهبية 90 غم'));
  assert.ok(store1Values.includes('جبن ويلي 200 غم'));

  const bytes = await finalizeA4WorkbookBytes(wb, ['landscape', 'portrait', 'portrait'], [0, 0, 0]);
  const zip = await JSZip.loadAsync(bytes);
  const sheet1Xml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
  const sheet2Xml = await zip.file('xl/worksheets/sheet2.xml')?.async('string');
  const sheet3Xml = await zip.file('xl/worksheets/sheet3.xml')?.async('string');

  assert.ok(sheet1Xml?.includes('orientation="landscape"'));
  assert.ok(sheet1Xml?.includes('paperSize="9"'));
  assert.ok(sheet1Xml?.includes('rightToLeft="1"'));
  assert.ok(sheet2Xml?.includes('orientation="portrait"'));
  assert.ok(sheet2Xml?.includes('paperSize="9"'));
  assert.ok(sheet3Xml?.includes('orientation="portrait"'));
  assert.ok(sheet3Xml?.includes('paperSize="9"'));
});
