import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFieldVisitCsv,
  canDeleteFieldReport,
  computeFieldVisitKPIs,
  createDefaultMatrixRows,
  cycleMatrixCellStatus,
  formatFieldReportWhatsAppText,
  getMatrixCellKey,
  scopeFieldReportsByUser,
} from './fieldVisitLogic';
import type { FieldVisitReport, User } from '../types';

const makeSampleReport = (overrides: Partial<FieldVisitReport> = {}): FieldVisitReport => ({
  id: 'fvr-test-1',
  title: 'جولة طريق بعقوبة - الخالص',
  province: 'ديالى',
  routeName: 'شارع الطابو - بعقوبة',
  date: '2026-12-09',
  authorId: 'user-mgr-diyala',
  authorName: 'عمر عبدالرحمن',
  reportedStoreCount: 2,
  useAutoStoreCount: true,
  activities: ['إعادة تفعيل زبون متوقف منذ 45 يوماً', 'تدريب البائع على عرض القشطة'],
  threats: ['منافسة سعرية في القشطة الذهبية'],
  recommendations: ['تجهيز عرض 12+1 لمدة أسبوعين'],
  stores: [
    {
      id: 's1',
      storeName: 'ماركت النور',
      note: 'تم تحصيل فاتورة 15 كارتون',
      hasOrderOrInvoice: true,
      isReactivated: true,
      hasReturnsOrCompetition: false,
    },
    {
      id: 's2',
      storeName: 'أسواق السلام',
      note: 'رصد منتج منافس ومادة قريبة الانتهاء',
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
    [getMatrixCellKey('r1', 's1')]: 'ordered',
    [getMatrixCellKey('r1', 's2')]: 'shortage',
    [getMatrixCellKey('r2', 's1')]: 'available',
    [getMatrixCellKey('r2', 's2')]: 'unavailable',
  },
  photos: [],
  createdAt: '2026-12-09T08:00:00.000Z',
  updatedAt: '2026-12-09T08:00:00.000Z',
  ...overrides,
});

test('createDefaultMatrixRows initializes all 17 default categories', () => {
  const rows = createDefaultMatrixRows();
  assert.equal(rows.length, 17);
  assert.equal(rows[0].productName, 'قشطة');
});

test('cycleMatrixCellStatus rotates through available -> ordered -> shortage -> unavailable', () => {
  assert.equal(cycleMatrixCellStatus(undefined), 'available');
  assert.equal(cycleMatrixCellStatus('available'), 'ordered');
  assert.equal(cycleMatrixCellStatus('ordered'), 'shortage');
  assert.equal(cycleMatrixCellStatus('shortage'), 'unavailable');
  assert.equal(cycleMatrixCellStatus('unavailable'), 'available');
});

test('computeFieldVisitKPIs calculates stores, orders, reactivated, and issues accurately', () => {
  const report = makeSampleReport();
  const kpis = computeFieldVisitKPIs(report);
  assert.equal(kpis.storesVisitedCount, 2);
  assert.equal(kpis.ordersOrInvoicesCount, 1);
  assert.equal(kpis.reactivatedCount, 1);
  assert.equal(kpis.issuesOrCompetitionCount, 2); // s1 has non-empty note; s2 has shortage/unavailable + note
  assert.equal(kpis.availableCellsCount, 1);
  assert.equal(kpis.orderedCellsCount, 1);
  assert.equal(kpis.shortageCellsCount, 1);
  assert.equal(kpis.unavailableCellsCount, 1);

  const manualCountReport = makeSampleReport({ useAutoStoreCount: false, reportedStoreCount: 9 });
  assert.equal(computeFieldVisitKPIs(manualCountReport).storesVisitedCount, 9);
});

test('scopeFieldReportsByUser and canDeleteFieldReport enforce province isolation', () => {
  const reports = [
    makeSampleReport({ id: 'r-diyala', province: 'ديالى', authorId: 'user-mgr-diyala' }),
    makeSampleReport({ id: 'r-tikrit', province: 'تكريت', authorId: 'user-mgr-tikrit' }),
  ];
  const admin: User = {
    id: 'user-super-admin',
    name: 'ياسر عامر',
    username: 'yasser.amer',
    email: '',
    role: 'super_admin',
    province: 'all',
    phone: '077',
    active: true,
  };
  const tikritMgr: User = {
    id: 'user-mgr-tikrit',
    name: 'محمد ذياب',
    username: 'mohammed.tikrit',
    email: '',
    role: 'sales_manager',
    province: 'تكريت',
    phone: '077',
    active: true,
  };

  assert.equal(scopeFieldReportsByUser(reports, admin).length, 2);
  assert.deepEqual(
    scopeFieldReportsByUser(reports, tikritMgr).map((r) => r.id),
    ['r-tikrit']
  );
  assert.equal(canDeleteFieldReport(reports[0], tikritMgr), false);
  assert.equal(canDeleteFieldReport(reports[1], tikritMgr), true);
  assert.equal(canDeleteFieldReport(reports[0], admin), true);
});

test('formatFieldReportWhatsAppText and buildFieldVisitCsv output Arabic structured summaries', () => {
  const report = makeSampleReport();
  const wa = formatFieldReportWhatsAppText(report);
  assert.ok(wa.includes('جولة طريق بعقوبة - الخالص'));
  assert.ok(wa.includes('ماركت النور'));
  assert.ok(wa.includes('تجهيز عرض 12+1'));

  const csv = buildFieldVisitCsv(report);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('ماركت النور'));
  assert.ok(csv.includes('+ (تم طلب)'));
  assert.ok(csv.includes('! (نقص/منافسة)'));
});

test('resolveStoreFieldReport isolates per-store data and computes available totals', async () => {
  const { createEmptyStoreColumn, resolveStoreFieldReport } = await import('./fieldVisitLogic');

  const customStore = createEmptyStoreColumn('أسواق المأمون', '2026-12-10', {
    storeType: 'مول',
    ownerName: 'أحمد العزاوي',
    phone: '07701112233',
    hasOrderOrInvoice: true,
  });
  customStore.activities = ['تفعيل عرض جديد داخل البراد'];
  customStore.threats = ['خصم منافس على اللبن'];
  customStore.recommendations = ['متابعة أسبوعية لثلاجة الألبان'];
  customStore.availableItems = [
    {
      productId: 'p-1',
      productName: 'قشطة فاخرة 100 غم',
      category: 'قشطة',
      qty: 20,
      unitWeightKg: 0.1,
      totalWeightKg: 2.0,
    },
    {
      productId: 'p-6',
      productName: 'حليب بطل 1 لتر',
      category: 'حليب بطل',
      qty: 10,
      unitWeightKg: 1.03,
      totalWeightKg: 10.3,
    },
  ];
  customStore.unavailableItems = [
    {
      productId: 'p-15',
      productName: 'دانيت شوكولاتة 100 غم',
      category: 'دانيت',
      reason: 'نفاد الكمية من المخزن الفرعي',
    },
  ];

  customStore.photos = Array.from({ length: 6 }, (_, i) => ({
    id: `sph-${i + 1}`,
    dataUrl: `data:image/jpeg;base64,test${i + 1}`,
    caption: `صورة ${i + 1}`,
  }));

  const otherStore = createEmptyStoreColumn('سوبرماركت آخر', '2026-12-10');

  const report = makeSampleReport({
    stores: [customStore, otherStore],
    matrixCells: {
      [getMatrixCellKey('r1', customStore.id)]: 'available',
    },
  });

  const resolved = resolveStoreFieldReport(report, customStore);
  const resolvedOther = resolveStoreFieldReport(report, otherStore);
  assert.equal(resolved.visitDate, '2026-12-10');
  assert.equal(resolved.storeType, 'مول');
  assert.equal(resolved.ownerName, 'أحمد العزاوي');
  assert.equal(resolved.activities[0], 'تفعيل عرض جديد داخل البراد');
  assert.equal(resolved.threats[0], 'خصم منافس على اللبن');
  assert.equal(resolved.recommendations[0], 'متابعة أسبوعية لثلاجة الألبان');
  assert.equal(resolved.totalAvailableQty, 30);
  assert.equal(resolved.totalAvailableWeightKg, 12.3);
  assert.equal(resolved.unavailableItems.length, 1);
  assert.equal(resolved.shelfStatuses.length, 1);
  assert.equal(resolved.shelfStatuses[0].status, 'available');
  assert.equal(resolved.photos.length, 5);
  assert.equal(resolvedOther.photos.length, 0);
});

