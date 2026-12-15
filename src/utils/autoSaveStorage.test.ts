import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearFieldReportDraft,
  clearSingleVisitDraft,
  formatAutoSaveTime,
  loadFieldReportDraft,
  loadSingleVisitDraft,
  saveFieldReportDraft,
  saveSingleVisitDraft,
  FIELD_REPORT_DRAFT_KEY,
  SINGLE_VISIT_DRAFT_KEY,
} from './autoSaveStorage';
import type { FieldVisitReport } from '../types';

// Mock localStorage on globalThis for node:test
class MemoryStorage implements Storage {
  private store: Map<string, string> = new Map();
  get length(): number {
    return this.store.size;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

// Set up fake window and localStorage
const memStorage = new MemoryStorage();
(globalThis as unknown as { window: { localStorage: Storage } }).window = {
  localStorage: memStorage,
};

test('saveFieldReportDraft saves to localStorage and loadFieldReportDraft retrieves it', () => {
  memStorage.clear();
  const sampleDraft: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'> = {
    title: 'مسودة جولة تجريبية',
    province: 'ديالى',
    routeName: 'طريق بغداد',
    date: '2026-12-15',
    authorName: 'عمر عبدالرحمن',
    reportedStoreCount: 1,
    useAutoStoreCount: true,
    activities: ['ترتيب الواجهة'],
    threats: [],
    recommendations: [],
    stores: [
      {
        id: 'st-temp-1',
        storeName: 'ماركت النجمة',
        note: '',
        hasOrderOrInvoice: true,
        visitDate: '2026-12-15',
        storeType: 'مفرد',
        availableItems: [
          {
            productId: 'p-1',
            productName: 'قشطة',
            category: 'قشطة',
            qty: 10,
            unitWeightKg: 0.1,
            totalWeightKg: 1.0,
          },
        ],
        unavailableItems: [],
        photos: [],
      },
    ],
    matrixRows: [],
    matrixCells: {},
    photos: [],
  };

  const success = saveFieldReportDraft({
    draft: sampleDraft,
    selectedReportId: 'rep-custom-1',
    activeStoreId: 'st-temp-1',
    lastSavedTimestamp: Date.now(),
    userId: 'user-mgr-diyala',
  });

  assert.equal(success, true);

  const loaded = loadFieldReportDraft('user-mgr-diyala');
  assert.ok(loaded);
  assert.equal(loaded?.draft.title, 'مسودة جولة تجريبية');
  assert.equal(loaded?.draft.stores[0].storeName, 'ماركت النجمة');
  assert.equal(loaded?.selectedReportId, 'rep-custom-1');
  assert.equal(loaded?.activeStoreId, 'st-temp-1');

  // Should reject if requested by another user ID
  const wrongUser = loadFieldReportDraft('another-user');
  assert.equal(wrongUser, null);

  clearFieldReportDraft();
  assert.equal(loadFieldReportDraft('user-mgr-diyala'), null);
});

test('saveSingleVisitDraft saves and restores in-progress visit inputs', () => {
  memStorage.clear();
  const success = saveSingleVisitDraft({
    customerName: 'سوبرماركت الرشيد',
    ownerName: 'أبو أحمد',
    phone: '07701122334',
    storeType: 'مول',
    province: 'تكريت',
    date: '2026-12-15',
    notes: 'ملاحظة زيارة مهمة لم تنته بعد',
    items: [
      {
        productId: 'p-1',
        productName: 'قشطة 100 غم',
        category: 'قشطة',
        qty: 15,
        unitWeightKg: 0.1,
        totalWeightKg: 1.5,
      },
    ],
    unavailableItems: [
      {
        productId: 'p-2',
        productName: 'دانيت شوكولاتة',
        category: 'دانيت',
        reason: 'نفاد الكمية',
      },
    ],
    lastSavedTimestamp: Date.now(),
    userId: 'user-mgr-tikrit',
  });

  assert.equal(success, true);

  const loaded = loadSingleVisitDraft('user-mgr-tikrit');
  assert.ok(loaded);
  assert.equal(loaded?.customerName, 'سوبرماركت الرشيد');
  assert.equal(loaded?.ownerName, 'أبو أحمد');
  assert.equal(loaded?.items.length, 1);
  assert.equal(loaded?.unavailableItems.length, 1);

  clearSingleVisitDraft();
  assert.equal(loadSingleVisitDraft('user-mgr-tikrit'), null);
});

test('formatAutoSaveTime formats human-friendly Arabic times', () => {
  const now = Date.now();
  assert.equal(formatAutoSaveTime(now - 1000), 'محفوظ الآن');
  assert.equal(formatAutoSaveTime(now - 25000), 'محفوظ منذ 25 ثانية');
  assert.equal(formatAutoSaveTime(now - 120000), 'محفوظ منذ 2 دقيقة');
  assert.equal(formatAutoSaveTime(0), 'محفوظ تلقائياً');
});
