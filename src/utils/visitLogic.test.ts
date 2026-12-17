import test from 'node:test';
import assert from 'node:assert/strict';
import { User, VisitRecord } from '../types';
import {
  getTodayLocalYYYYMMDD,
} from './formatters';
import {
  aggregateCustomerSummaries,
  buildCustomerInventoryDigest,
  calculateVisitTotals,
  canDeleteVisit,
  canEditVisit,
  computeManagerStats,
  getVisitTotalPhotosCount,
  scopeUsersByUser,
  scopeVisitsByUser,
} from './visitLogic';

const superAdmin: User = {
  id: 'admin-1',
  name: 'ياسر عامر',
  username: 'yasser.amer',
  email: 'admin@sda.iq',
  role: 'super_admin',
  province: 'all',
  phone: '07700000000',
  active: true,
};

const sdaManager: User = {
  id: 'sda-1',
  name: 'مصطفى فاضل',
  username: 'mustafa.fadhil',
  email: 'mustafa@sda.iq',
  role: 'sda_manager',
  province: 'all',
  phone: '07711223344',
  active: true,
};

const tikritManager: User = {
  id: 'mgr-tk',
  name: 'محمد ذياب',
  username: 'mohammed.tikrit',
  email: 'mohammed.t@sda.iq',
  role: 'sales_manager',
  province: 'تكريت',
  phone: '07800000001',
  active: true,
};

const anbarManager: User = {
  id: 'mgr-an',
  name: 'محمد مخلف',
  username: 'mohammed.anbar',
  email: 'mohammed.a@sda.iq',
  role: 'sales_manager',
  province: 'الأنبار',
  phone: '07800000002',
  active: true,
};

const sampleVisits: VisitRecord[] = [
  {
    id: 'v1',
    customerName: 'ماركت البشير',
    storeType: 'مول',
    province: 'تكريت',
    managerId: 'mgr-tk',
    managerName: 'محمد ذياب',
    date: '2026-12-09',
    timestamp: '2026-12-09T09:30:00Z',
    items: [
      {
        productId: 'p1',
        productName: 'قشطة 100 غم',
        category: 'قشطة',
        qty: 50,
        unitWeightKg: 0.1,
        totalWeightKg: 5,
      },
    ],
    unavailableItems: [
      {
        productId: 'p2',
        productName: 'جبن ويلي 200 غم',
        category: 'جبن ويلي',
        reason: 'نفاد الكمية من المحل',
      },
    ],
    totalWeightKg: 5,
    totalItemsCount: 50,
    createdAt: '2026-12-09T09:30:00Z',
  },
  {
    id: 'v2',
    customerName: 'ماركت الرمادي',
    storeType: 'جملة',
    province: 'الأنبار',
    managerId: 'mgr-an',
    managerName: 'محمد مخلف',
    date: '2026-12-09',
    timestamp: '2026-12-09T10:00:00Z',
    items: [
      {
        productId: 'p6',
        productName: 'حليب 1 لتر',
        category: 'حليب بطل',
        qty: 20,
        unitWeightKg: 1,
        totalWeightKg: 20,
      },
    ],
    unavailableItems: [],
    totalWeightKg: 20,
    totalItemsCount: 20,
    createdAt: '2026-12-09T10:00:00Z',
  },
];

test('sales_manager strictly sees only their own visits and self user record', () => {
  const allUsers = [superAdmin, sdaManager, tikritManager, anbarManager];
  const scopedVisits = scopeVisitsByUser(sampleVisits, tikritManager);
  const scopedUsers = scopeUsersByUser(allUsers, tikritManager);

  assert.equal(scopedVisits.length, 1);
  assert.equal(scopedVisits[0].managerId, 'mgr-tk');
  assert.equal(scopedUsers.length, 1);
  assert.equal(scopedUsers[0].id, 'mgr-tk');
});

test('sda_manager sees all branch managers visits and branch manager list', () => {
  const allUsers = [superAdmin, sdaManager, tikritManager, anbarManager];
  const scopedVisits = scopeVisitsByUser(sampleVisits, sdaManager);
  const scopedUsers = scopeUsersByUser(allUsers, sdaManager);

  assert.equal(scopedVisits.length, 2);
  assert.equal(scopedUsers.some((u) => u.id === 'mgr-tk'), true);
  assert.equal(scopedUsers.some((u) => u.id === 'mgr-an'), true);
  assert.equal(scopedUsers.some((u) => u.id === 'admin-1'), false);
});

test('super_admin sees all visits and all users', () => {
  const allUsers = [superAdmin, sdaManager, tikritManager, anbarManager];
  assert.equal(scopeVisitsByUser(sampleVisits, superAdmin).length, 2);
  assert.equal(scopeUsersByUser(allUsers, superAdmin).length, 4);
});

test('branch sales_manager can delete their own visit and super_admin can delete any visit', () => {
  assert.equal(canDeleteVisit(sampleVisits[0], tikritManager), true);
  assert.equal(canDeleteVisit(sampleVisits[1], tikritManager), false);
  assert.equal(canDeleteVisit(sampleVisits[0], sdaManager), false);
  assert.equal(canDeleteVisit(sampleVisits[0], superAdmin), true);
});

test('branch sales_manager can edit their own visit and super_admin can edit', () => {
  assert.equal(canEditVisit(sampleVisits[0], tikritManager), true);
  assert.equal(canEditVisit(sampleVisits[1], tikritManager), false);
  assert.equal(canEditVisit(sampleVisits[0], sdaManager), false);
  assert.equal(canEditVisit(sampleVisits[0], superAdmin), true);
});

test('calculateVisitTotals sums item quantities and weights accurately', () => {
  const totals = calculateVisitTotals([
    { qty: 100, unitWeightKg: 0.09, totalWeightKg: 9 },
    { qty: 10, unitWeightKg: 1.03, totalWeightKg: 10.3 },
  ]);
  assert.equal(totals.totalItemsCount, 110);
  assert.equal(totals.totalWeightKg, 19.3);
});

test('computeManagerStats aggregates visits, weights, and unavailable items for a manager', () => {
  const stats = computeManagerStats('mgr-tk', sampleVisits);
  assert.equal(stats.visitsCount, 1);
  assert.equal(stats.totalWeightKg, 5);
  assert.equal(stats.totalItemsCount, 50);
  assert.equal(stats.unavailableItemsCount, 1);
  assert.equal(stats.uniqueShopsCount, 1);
});

test('aggregateCustomerSummaries groups visits per shop name including unavailable counts', () => {
  const summaries = aggregateCustomerSummaries([
    ...sampleVisits,
    { ...sampleVisits[0], id: 'v3', date: '2026-12-10' },
  ]);
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].name, 'ماركت البشير');
  assert.equal(summaries[0].count, 2);
  assert.equal(summaries[0].unavailableCount, 2);
  assert.equal(summaries[0].latestDate, '2026-12-10');
});

test('buildCustomerInventoryDigest aggregates shop overview, categories, available items, and unavailable items', () => {
  const digest = buildCustomerInventoryDigest('ماركت البشير', [
    sampleVisits[0],
    {
      ...sampleVisits[0],
      id: 'v3',
      date: '2026-12-10',
      items: [
        {
          productId: 'p1',
          productName: 'قشطة 100 غم',
          category: 'قشطة',
          qty: 30,
          unitWeightKg: 0.1,
          totalWeightKg: 3,
        },
      ],
      totalItemsCount: 30,
      totalWeightKg: 3,
      unavailableItems: [],
    },
  ]);

  assert.equal(digest.visitsCount, 2);
  assert.equal(digest.totalItemsCount, 80);
  assert.equal(digest.totalWeightKg, 8);
  assert.equal(digest.totalUnavailableCount, 1);
  assert.equal(digest.categoryRows.length, 1);
  assert.equal(digest.categoryRows[0].qty, 80);
  assert.equal(digest.categoryRows[0].weightSharePct, 100);
  assert.equal(digest.availableRows.length, 2);
  assert.equal(digest.availableRows[0].visitDate, '2026-12-10');
  assert.equal(digest.unavailableRows.length, 1);
  assert.equal(digest.totalPhotosCount, 0);
});

test('getVisitTotalPhotosCount and buildCustomerInventoryDigest aggregate available, unavailable/competitor, and general visit photos', () => {
  const visitWithPhotos: VisitRecord = {
    ...sampleVisits[0],
    id: 'v-photos',
    availablePhotos: [
      { id: 'ap1', dataUrl: 'data:image/jpeg;base64,abc', caption: 'صورة الرف' },
    ],
    unavailablePhotos: [
      { id: 'up1', dataUrl: 'data:image/jpeg;base64,def', caption: 'منتج منافس' },
      { id: 'up2', dataUrl: 'data:image/jpeg;base64,ghi', caption: 'فراغ بالثلاجة' },
    ],
    visitPhotos: [
      { id: 'vp1', dataUrl: 'data:image/jpeg;base64,jkl', caption: 'واجهة المحل' },
    ],
  };

  assert.equal(getVisitTotalPhotosCount(visitWithPhotos), 4);
  const digest = buildCustomerInventoryDigest('ماركت البشير', [visitWithPhotos]);
  assert.equal(digest.totalPhotosCount, 4);
  assert.equal(digest.photoRows[0].section, 'available');
  assert.equal(digest.photoRows[1].section, 'unavailable');
  assert.equal(digest.photoRows[3].section, 'visit');
});

test('getTodayLocalYYYYMMDD formats local year, month, and day with zero padding', () => {
  const sampleDate = new Date(2026, 2, 5, 23, 59, 59); // March 5, 2026 local time
  assert.equal(getTodayLocalYYYYMMDD(sampleDate), '2026-03-05');
  assert.match(getTodayLocalYYYYMMDD(), /^\d{4}-\d{2}-\d{2}$/);
});
