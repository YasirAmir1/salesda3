import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllToursManagerReports,
  buildFieldVisitCsv,
  canDeleteFieldReport,
  computeFieldVisitKPIs,
  computeStorePhotoPlacement,
  createDefaultMatrixRows,
  cycleMatrixCellStatus,
  extractManagerFilterOptions,
  filterReportsBySelectedStores,
  formatFieldReportBadgeTitle,
  formatFieldReportWhatsAppText,
  getMatrixCellKey,
  getTourStoreCompositeKey,
  resolveCatalogProductMatch,
  scopeFieldReportsByUser,
} from './fieldVisitLogic';
import type { FieldVisitReport, Product, User } from '../types';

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

test('formatFieldReportBadgeTitle formats numbered store report label with province and date', () => {
  assert.equal(
    formatFieldReportBadgeTitle(3, 'ديالى', '2026-12-15'),
    'تقرير محلات رقم (3) ديالى بتاريخ 2026-12-15'
  );
  assert.equal(
    formatFieldReportBadgeTitle(0, 'تكريت', '2026-12-15'),
    'تقرير محلات رقم (1) تكريت بتاريخ 2026-12-15'
  );
});

test('resolveCatalogProductMatch resolves catalog category by product id, exact name, or extra whitespace', () => {
  const catalog: Product[] = [
    {
      id: 'p-1',
      name: 'قشطة فاخرة 100 غم',
      category: 'قشطة',
      unitWeightKg: 0.1,
      unitWeightInput: 100,
      weightUnit: 'g',
      unitsPerCarton: 24,
      createdAt: '2026-01-01',
    },
    {
      id: 'p-2',
      name: 'جبن ويلي مثلثات 120 غم',
      category: 'جبن ويلي',
      unitWeightKg: 0.12,
      unitWeightInput: 120,
      weightUnit: 'g',
      unitsPerCarton: 24,
      createdAt: '2026-01-01',
    },
  ];

  assert.equal(resolveCatalogProductMatch('  قشطة   فاخرة 100 غم ', catalog)?.category, 'قشطة');
  assert.equal(resolveCatalogProductMatch('جبن ويلي مثلثات 120 غم (جبن ويلي)', catalog)?.category, 'جبن ويلي');
  assert.equal(resolveCatalogProductMatch('', catalog, 'p-2')?.category, 'جبن ويلي');
  assert.equal(resolveCatalogProductMatch('منتج غير موجود', catalog), undefined);
});

test('buildAllToursManagerReports includes every store visit across all tours and live draft edits', () => {
  const rep1 = makeSampleReport({
    id: 'rep-1',
    authorId: 'mgr-1',
    authorName: 'محمد ذياب',
    province: 'تكريت',
    stores: [
      { id: 's1', storeName: 'محل 1', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
      { id: 's2', storeName: 'محل 2', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
    ],
  });
  const rep2 = makeSampleReport({
    id: 'rep-2',
    authorId: 'mgr-2',
    authorName: 'عمر عبدالرحمن',
    province: 'ديالى',
    stores: [
      { id: 's3', storeName: 'محل 3', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
    ],
  });

  // Case 1: Live unsaved store added to rep1
  const editedDraft = {
    ...rep1,
    stores: [
      ...rep1.stores,
      { id: 's4', storeName: 'محل 4 جديد', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
    ],
  };

  const mergedAll = buildAllToursManagerReports({
    savedReports: [rep1, rep2],
    currentDraft: editedDraft,
    selectedReportId: 'rep-1',
    currentUser: { id: 'mgr-1', name: 'محمد ذياب' },
  });
  assert.equal(mergedAll.length, 2);
  assert.equal(mergedAll.reduce((sum, r) => sum + r.stores.length, 0), 4);
  assert.equal(mergedAll[0].stores[2].storeName, 'محل 4 جديد');

  // Case 2: Unsaved brand-new tour draft (selectedReportId = null) with 1 store
  const newTourDraft = {
    ...makeSampleReport({
      authorName: 'محمد ذياب',
      stores: [{ id: 's5', storeName: 'محل مسودة', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false }],
    }),
  };
  const withNewDraft = buildAllToursManagerReports({
    savedReports: [rep1, rep2],
    currentDraft: newTourDraft,
    selectedReportId: null,
    currentUser: { id: 'mgr-1', name: 'محمد ذياب' },
  });
  assert.equal(withNewDraft.length, 3);
  assert.equal(withNewDraft.reduce((sum, r) => sum + r.stores.length, 0), 4);

  // Case 3: Manager filter options and filtering
  const options = extractManagerFilterOptions(mergedAll);
  assert.equal(options.length, 2);
  assert.equal(options[0].storesCount, 3);
  assert.equal(options[1].storesCount, 1);

  const filteredMgr2 = buildAllToursManagerReports({
    savedReports: [rep1, rep2],
    currentDraft: editedDraft,
    selectedReportId: 'rep-1',
    currentUser: { id: 'mgr-1', name: 'محمد ذياب' },
    managerFilter: 'mgr-2',
  });
  assert.equal(filteredMgr2.length, 1);
  assert.equal(filteredMgr2[0].stores[0].storeName, 'محل 3');
});

test('filterReportsBySelectedStores keeps only checked stores across tours', () => {
  const rep1 = makeSampleReport({
    id: 'rep-1',
    stores: [
      { id: 's1', storeName: 'محل 1', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
      { id: 's2', storeName: 'محل 2', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
    ],
  });
  const rep2 = makeSampleReport({
    id: 'rep-2',
    stores: [
      { id: 's3', storeName: 'محل 3', note: '', hasOrderOrInvoice: false, isReactivated: false, hasReturnsOrCompetition: false },
    ],
  });

  const selected = new Set([
    getTourStoreCompositeKey('rep-1', 's2'),
    getTourStoreCompositeKey('rep-2', 's3'),
  ]);
  const result = filterReportsBySelectedStores([rep1, rep2], selected);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0].stores.map((s) => s.id), ['s2']);
  assert.deepEqual(result[1].stores.map((s) => s.id), ['s3']);
  assert.equal(filterReportsBySelectedStores([rep1, rep2], new Set()).length, 0);
});

test('computeStorePhotoPlacement moves 2 photos under small unavailable box and enlarges remaining 3', () => {
  const tallAvailShortUnavail = computeStorePhotoPlacement({
    availableCount: 19,
    unavailableCount: 1,
    interactiveSlots: true,
    uploadedCount: 0,
  });
  assert.equal(tallAvailShortUnavail.isEnlargedLayout, true);
  assert.deepEqual(tallAvailShortUnavail.underUnavailableIndices, [3, 4]);
  assert.deepEqual(tallAvailShortUnavail.bottomIndices, [0, 1, 2]);
  assert.equal(tallAvailShortUnavail.bottomColumns, 3);

  const balanced = computeStorePhotoPlacement({
    availableCount: 3,
    unavailableCount: 6,
    interactiveSlots: false,
    uploadedCount: 2,
  });
  assert.equal(balanced.isEnlargedLayout, false);
  assert.deepEqual(balanced.underUnavailableIndices, []);
  assert.deepEqual(balanced.bottomIndices, [0, 1]);
  assert.equal(balanced.bottomColumns, 2);

  const tallAvailWithShelfStatus = computeStorePhotoPlacement({
    availableCount: 24,
    unavailableCount: 5,
    interactiveSlots: true,
    uploadedCount: 0,
    shelfStatusCount: 6,
  });
  assert.equal(tallAvailWithShelfStatus.isEnlargedLayout, true);
  // Allocates 1 photo under Section 5 on left column, 4 photos at bottom
  assert.deepEqual(tallAvailWithShelfStatus.underUnavailableIndices, [4]);
  assert.deepEqual(tallAvailWithShelfStatus.bottomIndices, [0, 1, 2, 3]);
  assert.equal(tallAvailWithShelfStatus.bottomColumns, 4);
});



