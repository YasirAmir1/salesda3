import {
  DEFAULT_CATEGORIES,
  FieldVisitMatrixRow,
  FieldVisitPhoto,
  FieldVisitReport,
  FieldVisitStoreColumn,
  MatrixCellStatus,
  StoreType,
  UnavailableVisitItem,
  User,
  VisitItem,
} from '../types';

export const MATRIX_STATUS_ORDER: MatrixCellStatus[] = [
  'available',
  'ordered',
  'shortage',
  'unavailable',
];

export const MATRIX_CELL_META: Record<
  MatrixCellStatus,
  {
    symbol: string;
    label: string;
    shortLabel: string;
    badgeClass: string;
    printClass: string;
  }
> = {
  available: {
    symbol: '✓',
    label: 'متوفر / جيد على الرف',
    shortLabel: 'متوفر',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60',
    printClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
  ordered: {
    symbol: '+',
    label: 'تم طلب / فاتورة',
    shortLabel: 'تم طلب',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/60',
    printClass: 'bg-indigo-50 text-indigo-800 border-indigo-300',
  },
  shortage: {
    symbol: '!',
    label: 'نقص / تراجع حصة أو منافسة قوية',
    shortLabel: 'نقص/منافسة',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/60',
    printClass: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  unavailable: {
    symbol: '×',
    label: 'غير متوفر / منتهي الصلاحية',
    shortLabel: 'غير متوفر',
    badgeClass: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900/60',
    printClass: 'bg-rose-50 text-rose-800 border-rose-300',
  },
};

export function createDefaultMatrixRows(): FieldVisitMatrixRow[] {
  return DEFAULT_CATEGORIES.map((category, idx) => ({
    id: `row-cat-${idx + 1}`,
    productName: category,
    category,
  }));
}

export function getMatrixCellKey(rowId: string, storeId: string): string {
  return `${rowId}__${storeId}`;
}

export function cycleMatrixCellStatus(current?: MatrixCellStatus): MatrixCellStatus {
  if (!current) return MATRIX_STATUS_ORDER[0];
  const idx = MATRIX_STATUS_ORDER.indexOf(current);
  if (idx === -1) return MATRIX_STATUS_ORDER[0];
  return MATRIX_STATUS_ORDER[(idx + 1) % MATRIX_STATUS_ORDER.length];
}

export interface FieldVisitKPIs {
  storesVisitedCount: number;
  ordersOrInvoicesCount: number;
  reactivatedCount: number;
  issuesOrCompetitionCount: number;
  availableCellsCount: number;
  orderedCellsCount: number;
  shortageCellsCount: number;
  unavailableCellsCount: number;
}

export function computeFieldVisitKPIs(
  report: Pick<
    FieldVisitReport,
    'stores' | 'matrixRows' | 'matrixCells' | 'reportedStoreCount' | 'useAutoStoreCount'
  >
): FieldVisitKPIs {
  const storesVisitedCount = report.useAutoStoreCount
    ? report.stores.length
    : Math.max(0, Number(report.reportedStoreCount) || 0);

  let ordersOrInvoicesCount = 0;
  let reactivatedCount = 0;
  let issuesOrCompetitionCount = 0;

  let availableCellsCount = 0;
  let orderedCellsCount = 0;
  let shortageCellsCount = 0;
  let unavailableCellsCount = 0;

  report.stores.forEach((store) => {
    let storeHasOrderedCell = false;
    let storeHasIssueCell = false;

    report.matrixRows.forEach((row) => {
      const status = report.matrixCells[getMatrixCellKey(row.id, store.id)];
      if (status === 'available') {
        availableCellsCount += 1;
      } else if (status === 'ordered') {
        orderedCellsCount += 1;
        storeHasOrderedCell = true;
      } else if (status === 'shortage') {
        shortageCellsCount += 1;
        storeHasIssueCell = true;
      } else if (status === 'unavailable') {
        unavailableCellsCount += 1;
        storeHasIssueCell = true;
      }
    });

    if (store.hasOrderOrInvoice || storeHasOrderedCell) {
      ordersOrInvoicesCount += 1;
    }
    if (store.isReactivated) {
      reactivatedCount += 1;
    }
    if (store.hasReturnsOrCompetition || storeHasIssueCell || store.note.trim().length > 0) {
      issuesOrCompetitionCount += 1;
    }
  });

  return {
    storesVisitedCount,
    ordersOrInvoicesCount,
    reactivatedCount,
    issuesOrCompetitionCount,
    availableCellsCount,
    orderedCellsCount,
    shortageCellsCount,
    unavailableCellsCount,
  };
}

export function scopeFieldReportsByUser(
  reports: FieldVisitReport[],
  currentUser: User
): FieldVisitReport[] {
  if (currentUser.role === 'super_admin' || currentUser.role === 'sda_manager') {
    return reports;
  }
  if (currentUser.role === 'sales_manager') {
    return reports.filter(
      (r) => r.province === currentUser.province || r.authorId === currentUser.id
    );
  }
  return [];
}

export function canDeleteFieldReport(
  report: FieldVisitReport,
  currentUser: User
): boolean {
  if (currentUser.role === 'super_admin') return true;
  if (currentUser.role === 'sales_manager') {
    return report.authorId === currentUser.id || report.province === currentUser.province;
  }
  return false;
}

export function formatFieldReportWhatsAppText(report: FieldVisitReport): string {
  const kpis = computeFieldVisitKPIs(report);
  const lines: string[] = [
    `*${report.title || 'تقرير زيارة مدير المبيعات الميداني'}*`,
    `المحافظة: ${report.province} | المسار: ${report.routeName || '-'}`,
    `التاريخ: ${report.date} | مُعدّ التقرير: ${report.authorName}`,
    '',
    '*ملخص الأرقام:*',
    `- المحلات المزورة: ${kpis.storesVisitedCount}`,
    `- الطلبات / الفواتير: ${kpis.ordersOrInvoicesCount}`,
    `- زبائن معاد تفعيلهم: ${kpis.reactivatedCount}`,
    `- ملاحظات / مرتجعات / منافسة: ${kpis.issuesOrCompetitionCount}`,
    '',
  ];

  if (report.activities.filter(Boolean).length > 0) {
    lines.push('*1) ملخص النشاطات وأبرز الإنجازات:*');
    report.activities
      .filter((a) => a.trim())
      .forEach((a, i) => lines.push(`${i + 1}. ${a.trim()}`));
    lines.push('');
  }

  if (report.threats.filter(Boolean).length > 0) {
    lines.push('*2) التهديدات والمنافسة في السوق:*');
    report.threats
      .filter((t) => t.trim())
      .forEach((t, i) => lines.push(`${i + 1}. ${t.trim()}`));
    lines.push('');
  }

  if (report.recommendations.filter(Boolean).length > 0) {
    lines.push('*3) التوصيات والمقترحات التنفيذية:*');
    report.recommendations
      .filter((r) => r.trim())
      .forEach((r, i) => lines.push(`${i + 1}. ${r.trim()}`));
    lines.push('');
  }

  if (report.stores.length > 0) {
    lines.push('*ملخص المحلات المزورة:*');
    report.stores.forEach((s, idx) => {
      const tags: string[] = [];
      if (s.hasOrderOrInvoice) tags.push('طلب/فاتورة');
      if (s.isReactivated) tags.push('إعادة تفعيل');
      if (s.hasReturnsOrCompetition) tags.push('ملاحظة/منافسة');
      const tagStr = tags.length > 0 ? ` [${tags.join('، ')}]` : '';
      const noteStr = s.note.trim() ? ` — ${s.note.trim()}` : '';
      lines.push(`${idx + 1}. ${s.storeName}${tagStr}${noteStr}`);
    });
  }

  return lines.join('\n').trim();
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export function buildFieldVisitCsv(report: FieldVisitReport): string {
  const header = ['الصنف / المنتج', 'الفئة', ...report.stores.map((s) => s.storeName)];
  const rows: string[][] = [header];

  report.matrixRows.forEach((row) => {
    const cells = report.stores.map((store) => {
      const status = report.matrixCells[getMatrixCellKey(row.id, store.id)];
      if (!status) return '-';
      const meta = MATRIX_CELL_META[status];
      return `${meta.symbol} (${meta.shortLabel})`;
    });
    rows.push([row.productName, row.category, ...cells]);
  });

  rows.push([
    'ملاحظات المحل',
    '-',
    ...report.stores.map((s) => s.note.trim() || '-'),
  ]);

  const body = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  // Prepend UTF-8 BOM so Excel opens Arabic CSV cleanly
  return `\uFEFF${body}`;
}

export interface StoreShelfStatusItem {
  rowId: string;
  productName: string;
  category: string;
  status: MatrixCellStatus;
}

export interface ResolvedStoreFieldReport {
  store: FieldVisitStoreColumn;
  visitDate: string;
  storeType: StoreType;
  ownerName: string;
  phone: string;
  activities: string[];
  threats: string[];
  recommendations: string[];
  availableItems: VisitItem[];
  unavailableItems: UnavailableVisitItem[];
  totalAvailableQty: number;
  totalAvailableWeightKg: number;
  shelfStatuses: StoreShelfStatusItem[];
  photos: FieldVisitPhoto[];
}

export function createEmptyStoreColumn(
  storeName: string,
  visitDate: string,
  flags: {
    hasOrderOrInvoice?: boolean;
    isReactivated?: boolean;
    hasReturnsOrCompetition?: boolean;
    storeType?: StoreType;
    ownerName?: string;
    phone?: string;
  } = {}
): FieldVisitStoreColumn {
  return {
    id: `st-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    storeName: storeName.trim(),
    note: '',
    hasOrderOrInvoice: Boolean(flags.hasOrderOrInvoice),
    isReactivated: Boolean(flags.isReactivated),
    hasReturnsOrCompetition: Boolean(flags.hasReturnsOrCompetition),
    visitDate,
    storeType: flags.storeType || 'مفرد',
    ownerName: flags.ownerName?.trim() || '',
    phone: flags.phone?.trim() || '',
    activities: [],
    threats: [],
    recommendations: [],
    availableItems: [],
    unavailableItems: [],
    photos: [],
  };
}

export function resolveStoreFieldReport(
  report: FieldVisitReport,
  store: FieldVisitStoreColumn
): ResolvedStoreFieldReport {
  const activitiesSource = Array.isArray(store.activities)
    ? store.activities
    : report.activities || [];
  const threatsSource = Array.isArray(store.threats)
    ? store.threats
    : report.threats || [];
  const recommendationsSource = Array.isArray(store.recommendations)
    ? store.recommendations
    : report.recommendations || [];

  const availableItems = Array.isArray(store.availableItems) ? store.availableItems : [];
  const unavailableItems = Array.isArray(store.unavailableItems) ? store.unavailableItems : [];

  const totalAvailableQty = availableItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const totalAvailableWeightKg =
    Math.round(
      availableItems.reduce((sum, item) => sum + (Number(item.totalWeightKg) || 0), 0) * 1000
    ) / 1000;

  const shelfStatuses: StoreShelfStatusItem[] = [];
  for (const row of report.matrixRows) {
    const status = report.matrixCells[getMatrixCellKey(row.id, store.id)];
    if (status) {
      shelfStatuses.push({
        rowId: row.id,
        productName: row.productName,
        category: row.category,
        status,
      });
    }
  }

  const photos = Array.isArray(store.photos) ? store.photos.slice(0, 5) : [];

  return {
    store,
    visitDate: store.visitDate || report.date,
    storeType: store.storeType || 'مفرد',
    ownerName: store.ownerName || '',
    phone: store.phone || '',
    activities: activitiesSource.map((x) => x.trim()).filter(Boolean),
    threats: threatsSource.map((x) => x.trim()).filter(Boolean),
    recommendations: recommendationsSource.map((x) => x.trim()).filter(Boolean),
    availableItems,
    unavailableItems,
    totalAvailableQty,
    totalAvailableWeightKg,
    shelfStatuses,
    photos,
  };
}

