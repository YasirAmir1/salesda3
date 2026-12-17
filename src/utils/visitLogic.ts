import { Province, StoreType, User, VisitItem, VisitPhoto, VisitRecord } from '../types';

/**
 * تصفية الزيارات حسب صلاحية المستخدم:
 * - مدير التطبيق (super_admin) ومدير مبيعات SDA (sda_manager): يشاهدان كافة الزيارات والتقارير عبر المحافظات
 * - مدير مبيعات الفرع (sales_manager): يشاهد زياراته وتقاريره التي سجلها بنفسه فقط
 */
export const scopeVisitsByUser = (
  visits: VisitRecord[],
  currentUser: User
): VisitRecord[] => {
  if (currentUser.role === 'super_admin' || currentUser.role === 'sda_manager') {
    return visits;
  }
  if (currentUser.role === 'sales_manager') {
    return visits.filter(
      (v) => v.managerId === currentUser.id || v.province === currentUser.province
    );
  }
  return [];
};

/**
 * تصفية المدراء حسب صلاحية المستخدم:
 * - مدير التطبيق (super_admin): يرى كافة الحسابات ويديرها
 * - مدير مبيعات SDA (sda_manager): يرى مدراء مبيعات الأفرع (لمتابعة تقاريرهم) وحسابه
 * - مدير مبيعات الفرع (sales_manager): يرى حسابه الشخصي فقط
 */
export const scopeUsersByUser = (users: User[], currentUser: User): User[] => {
  if (currentUser.role === 'super_admin') {
    return users;
  }
  if (currentUser.role === 'sda_manager') {
    return users.filter(
      (u) => u.role === 'sales_manager' || u.id === currentUser.id
    );
  }
  if (currentUser.role === 'sales_manager') {
    return users.filter((u) => u.id === currentUser.id);
  }
  return [];
};

/**
 * صلاحية حذف الزيارة أو التقرير:
 * متاحة لمدير التطبيق (super_admin) لحذف أي تقرير، ولمدير مبيعات الفرع (sales_manager) على زياراته الشخصية
 */
export const canDeleteVisit = (visit: VisitRecord, currentUser: User): boolean => {
  if (currentUser.role === 'super_admin') return true;
  return currentUser.role === 'sales_manager' && visit.managerId === currentUser.id;
};

/**
 * صلاحية تعديل الزيارة:
 * متاحة لمدير مبيعات الفرع المسؤول عن الزيارة (أو مدير التطبيق)
 */
export const canEditVisit = (visit: VisitRecord, currentUser: User): boolean => {
  return (
    (currentUser.role === 'sales_manager' && visit.managerId === currentUser.id) ||
    currentUser.role === 'super_admin'
  );
};

/**
 * حساب إجمالي القطع وإجمالي الوزن (كغم) لقائمة أصناف متوفرة
 */
export const calculateVisitTotals = (
  items: Pick<VisitItem, 'qty' | 'unitWeightKg' | 'totalWeightKg'>[]
): { totalItemsCount: number; totalWeightKg: number } => {
  const totalItemsCount = items.reduce((sum, item) => sum + item.qty, 0);
  const rawWeight = items.reduce(
    (sum, item) => sum + (item.totalWeightKg ?? item.qty * item.unitWeightKg),
    0
  );
  return {
    totalItemsCount,
    totalWeightKg: Math.round(rawWeight * 1000) / 1000,
  };
};

/**
 * إحصائيات مدير مبيعات محدد بناءً على الزيارات المتاحة ضمن نطاق الصلاحية
 */
export const computeManagerStats = (
  managerId: string,
  scopedVisits: VisitRecord[]
): {
  visitsCount: number;
  totalWeightKg: number;
  totalItemsCount: number;
  unavailableItemsCount: number;
  uniqueShopsCount: number;
  visits: VisitRecord[];
} => {
  const mgrVisits = scopedVisits
    .filter((v) => v.managerId === managerId)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalWeightKg = mgrVisits.reduce((sum, v) => sum + v.totalWeightKg, 0);
  const totalItemsCount = mgrVisits.reduce((sum, v) => sum + v.totalItemsCount, 0);
  const unavailableItemsCount = mgrVisits.reduce(
    (sum, v) => sum + (v.unavailableItems?.length || 0),
    0
  );
  const uniqueShopsCount = new Set(mgrVisits.map((v) => v.customerName)).size;

  return {
    visitsCount: mgrVisits.length,
    totalWeightKg: Math.round(totalWeightKg * 1000) / 1000,
    totalItemsCount,
    unavailableItemsCount,
    uniqueShopsCount,
    visits: mgrVisits,
  };
};

export interface CustomerSummary {
  name: string;
  storeType: StoreType;
  province: Province;
  count: number;
  totalWeight: number;
  unavailableCount: number;
  latestDate: string;
}

/**
 * تجميع قائمة المحلات والزبائن المزارة من سجل الزيارات
 */
export const aggregateCustomerSummaries = (
  visits: VisitRecord[]
): CustomerSummary[] => {
  const map = new Map<string, CustomerSummary>();

  visits.forEach((v) => {
    const existing = map.get(v.customerName);
    const unavailLen = v.unavailableItems?.length || 0;
    if (existing) {
      existing.count += 1;
      existing.totalWeight += v.totalWeightKg;
      existing.unavailableCount += unavailLen;
      if (new Date(v.date).getTime() >= new Date(existing.latestDate).getTime()) {
        existing.latestDate = v.date;
        existing.storeType = v.storeType;
      }
    } else {
      map.set(v.customerName, {
        name: v.customerName,
        storeType: v.storeType,
        province: v.province,
        count: 1,
        totalWeight: v.totalWeightKg,
        unavailableCount: unavailLen,
        latestDate: v.date,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
};

export interface CustomerCategorySummaryRow {
  category: string;
  itemsCount: number;
  qty: number;
  totalWeightKg: number;
  totalWeightTons: number;
  weightSharePct: number;
}

export interface CustomerAvailableItemRow {
  visitDate: string;
  managerName: string;
  category: string;
  productName: string;
  qty: number;
  unitWeightKg: number;
  totalWeightKg: number;
  unitsPerCarton?: number;
}

export interface CustomerUnavailableItemRow {
  visitDate: string;
  managerName: string;
  category: string;
  productName: string;
  reason: string;
}

export interface CustomerVisitPhotoRow {
  section: 'available' | 'unavailable' | 'visit';
  sectionLabel: string;
  visitDate: string;
  managerName: string;
  photo: VisitPhoto;
}

export interface CustomerInventoryDigest {
  customerName: string;
  latestVisit?: VisitRecord;
  visitsCount: number;
  totalItemsCount: number;
  totalWeightKg: number;
  totalWeightTons: number;
  totalUnavailableCount: number;
  totalPhotosCount: number;
  categoryRows: CustomerCategorySummaryRow[];
  availableRows: CustomerAvailableItemRow[];
  unavailableRows: CustomerUnavailableItemRow[];
  photoRows: CustomerVisitPhotoRow[];
}

export const getVisitTotalPhotosCount = (visit: Pick<VisitRecord, 'visitPhotos' | 'availablePhotos' | 'unavailablePhotos'>): number => {
  return (
    (visit.availablePhotos?.length || 0) +
    (visit.unavailablePhotos?.length || 0) +
    (visit.visitPhotos?.length || 0)
  );
};

/**
 * تجميع الملخص الموحد والشامل للمحل في تقرير واحد (بيانات المحل، ملخص الفئات، الأصناف المتوفرة، غير المتوفرة وأسبابها)
 */
export const buildCustomerInventoryDigest = (
  customerName: string,
  customerVisits: VisitRecord[]
): CustomerInventoryDigest => {
  const sortedVisits = [...customerVisits].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const latestVisit = sortedVisits[0];
  const totalItemsCount = sortedVisits.reduce((sum, v) => sum + v.totalItemsCount, 0);
  const totalWeightKg =
    Math.round(sortedVisits.reduce((sum, v) => sum + v.totalWeightKg, 0) * 1000) / 1000;
  const totalWeightTons = Math.round((totalWeightKg / 1000) * 1000) / 1000;
  const totalUnavailableCount = sortedVisits.reduce(
    (sum, v) => sum + (v.unavailableItems?.length || 0),
    0
  );

  const categoryMap = new Map<
    string,
    { itemsCount: number; qty: number; totalWeightKg: number }
  >();
  const availableRows: CustomerAvailableItemRow[] = [];
  const unavailableRows: CustomerUnavailableItemRow[] = [];
  const photoRows: CustomerVisitPhotoRow[] = [];

  sortedVisits.forEach((v) => {
    v.items.forEach((item) => {
      const prev = categoryMap.get(item.category) || {
        itemsCount: 0,
        qty: 0,
        totalWeightKg: 0,
      };
      prev.itemsCount += 1;
      prev.qty += item.qty;
      prev.totalWeightKg += item.totalWeightKg;
      categoryMap.set(item.category, prev);

      availableRows.push({
        visitDate: v.date,
        managerName: v.managerName,
        category: item.category,
        productName: item.productName,
        qty: item.qty,
        unitWeightKg: item.unitWeightKg,
        totalWeightKg: Math.round(item.totalWeightKg * 1000) / 1000,
        unitsPerCarton: item.unitsPerCarton,
      });
    });

    (v.unavailableItems || []).forEach((u) => {
      unavailableRows.push({
        visitDate: v.date,
        managerName: v.managerName,
        category: u.category,
        productName: u.productName,
        reason: u.reason,
      });
    });

    (v.availablePhotos || []).forEach((photo) => {
      photoRows.push({
        section: 'available',
        sectionLabel: 'صور الأصناف المتوفرة',
        visitDate: v.date,
        managerName: v.managerName,
        photo,
      });
    });

    (v.unavailablePhotos || []).forEach((photo) => {
      photoRows.push({
        section: 'unavailable',
        sectionLabel: 'صور غير المتوفر / المنافسين',
        visitDate: v.date,
        managerName: v.managerName,
        photo,
      });
    });

    (v.visitPhotos || []).forEach((photo) => {
      photoRows.push({
        section: 'visit',
        sectionLabel: 'صور الزيارة العامة',
        visitDate: v.date,
        managerName: v.managerName,
        photo,
      });
    });
  });

  const categoryRows: CustomerCategorySummaryRow[] = Array.from(categoryMap.entries())
    .map(([category, stats]) => {
      const weightKg = Math.round(stats.totalWeightKg * 1000) / 1000;
      const weightTons = Math.round((weightKg / 1000) * 1000) / 1000;
      const share = totalWeightKg > 0 ? Math.round((weightKg / totalWeightKg) * 1000) / 10 : 0;
      return {
        category,
        itemsCount: stats.itemsCount,
        qty: stats.qty,
        totalWeightKg: weightKg,
        totalWeightTons: weightTons,
        weightSharePct: share,
      };
    })
    .sort((a, b) => b.totalWeightKg - a.totalWeightKg);

  return {
    customerName,
    latestVisit,
    visitsCount: sortedVisits.length,
    totalItemsCount,
    totalWeightKg,
    totalWeightTons,
    totalUnavailableCount,
    totalPhotosCount: photoRows.length,
    categoryRows,
    availableRows,
    unavailableRows,
    photoRows,
  };
};
