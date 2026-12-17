export type Province = 'تكريت' | 'الأنبار' | 'ديالى';

export type UserRole = 'super_admin' | 'sda_manager' | 'sales_manager';

export interface User {
  id: string;
  staffId?: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  province: Province | 'all';
  phone: string;
  teamOrRoute?: string;
  avatar?: string;
  active: boolean;
  authVersion?: number;
  password?: string;
}

export const DEFAULT_CATEGORIES = [
  'قشطة',
  'جبن 1',
  'جبن ويلي',
  'حليب بطل',
  'حليب باكيت',
  'جبن بيتزا',
  'دوغ',
  'عصير',
  'لبن',
  'دانيت',
  'حلويات',
  'بيتزا جاهز وبركر ومقرمش',
  'صوصج',
  'خضراوات مجمدة و فنكر',
  'صلصات',
  'منتجات بروتين',
  'منتج جديد',
] as const;

export type CategoryName = typeof DEFAULT_CATEGORIES[number] | string;

export interface Product {
  id: string;
  name: string;
  category: CategoryName;
  unitWeightKg: number;
  unitWeightInput: number;
  weightUnit: 'kg' | 'g';
  code?: string;
  unitsPerCarton?: number;
  isCustom?: boolean;
  createdAt: string;
}

// خيارات نوع المحل الثلاثة
export type StoreType = 'جملة' | 'مفرد' | 'مول';

// تفاصيل كل صنف متوفر مسجل في زيارة وجرد الزبون
export interface VisitItem {
  productId: string;
  productName: string;
  category: string;
  qty: number; // عدد القطع المتوفرة لدى الزبون
  unitWeightKg: number; // وزن القطعة الواحدة بالكغم
  totalWeightKg: number; // إجمالي الوزن (الكمية × وزن القطعة)
  unitsPerCarton?: number;
}

// تفاصيل الأصناف غير المتوفرة في المحل وأسباب عدم توفرها
export interface UnavailableVisitItem {
  productId: string;
  productName: string;
  category: string;
  reason: string; // السبب الذي جعل الصنف غير متوفر
}

// صور التوثيق الميداني أثناء زيارة الزبون
export interface VisitPhoto {
  id: string;
  dataUrl: string;
  caption: string;
}

export type CustomerGrade = 'ممتاز' | 'جيد' | 'جديد';

// سجل زيارة وجرد الزبون (من قبل مدير المبيعات أو المدير العام)
export interface VisitRecord {
  id: string;
  customerName: string; // اسم المحل / الزبون
  ownerName?: string; // اسم صاحب المحل / المسؤول
  phone?: string; // رقم الهاتف
  storeType: StoreType; // نوع المحل: جملة | مفرد | مول
  customerGrade?: CustomerGrade; // تصنيف الزبون: ممتاز، جيد، جديد
  province: Province; // المحافظة: تكريت | الأنبار | ديالى
  managerId: string;
  managerName: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO
  items: VisitItem[]; // الأصناف المتوفرة
  unavailableItems: UnavailableVisitItem[]; // الأصناف غير المتوفرة وأسبابها
  visitPhotos?: VisitPhoto[]; // صور عامة للزيارة (واجهة المحل / الزيارة)
  availablePhotos?: VisitPhoto[]; // صور المنتجات المتوفرة لدى الزبون
  unavailablePhotos?: VisitPhoto[]; // صور الأصناف غير المتوفرة ومنتجات الشركات المنافسة
  totalWeightKg: number; // إجمالي الوزن بالكغم لجميع الأصناف المتوفرة
  totalItemsCount: number; // إجمالي عدد القطع المتوفرة
  notes?: string; // ملاحظات الزيارة
  createdAt: string;
}

export interface FilterState {
  province: Province | 'all';
  dateFilter: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'all';
  managerId: string;
  storeType: StoreType | 'all';
  category: string;
  searchQuery: string;
}

// ---- تقرير زيارة مدير المبيعات الميداني (Field Visit Report) ----
export type MatrixCellStatus = 'available' | 'ordered' | 'shortage' | 'unavailable';

export interface FieldVisitStoreColumn {
  id: string;
  storeName: string;
  note: string;
  hasOrderOrInvoice?: boolean;
  isReactivated?: boolean;
  hasReturnsOrCompetition?: boolean;
  visitDate?: string;
  storeType?: StoreType;
  ownerName?: string;
  phone?: string;
  activities?: string[];
  threats?: string[];
  recommendations?: string[];
  availableItems?: VisitItem[];
  unavailableItems?: UnavailableVisitItem[];
  photos?: FieldVisitPhoto[];
}

export interface FieldVisitMatrixRow {
  id: string;
  productName: string;
  category: string;
}

export interface FieldVisitPhoto {
  id: string;
  dataUrl: string;
  caption: string;
}

export interface FieldVisitReport {
  id: string;
  title: string;
  province: Province;
  routeName: string;
  date: string; // YYYY-MM-DD
  authorId: string;
  authorName: string;
  reportedStoreCount: number;
  useAutoStoreCount: boolean;
  activities: string[];
  threats: string[];
  recommendations: string[];
  stores: FieldVisitStoreColumn[];
  matrixRows: FieldVisitMatrixRow[];
  matrixCells: Record<string, MatrixCellStatus>; // key: `${rowId}__${storeId}`
  photos: FieldVisitPhoto[];
  createdAt: string;
  updatedAt: string;
}

