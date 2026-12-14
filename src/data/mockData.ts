import type {
  FieldVisitReport,
  Product,
  User,
  VisitRecord,
} from '../types/index.ts';
import { DEFAULT_CATEGORIES } from '../types/index.ts';

export const INITIAL_USERS: User[] = [
  {
    id: 'user-super-admin',
    name: 'ياسر عامر',
    username: 'yasser.amer',
    email: 'yasiramirit@gmail.com',
    role: 'super_admin',
    province: 'all',
    phone: '07701234567',
    teamOrRoute: 'مدير التطبيق والإدارة العليا (منطقة SDA)',
    active: true,
    password: '123456',
  },
  {
    id: 'user-sda-manager',
    name: 'مصطفى فاضل',
    username: 'mustafa.fadhil',
    email: 'mustafa.fadhil@sda-sales.iq',
    role: 'sda_manager',
    province: 'all',
    phone: '07711223344',
    teamOrRoute: 'مدير مبيعات منطقة SDA (متابعة كافة الفروع)',
    active: true,
    password: '123456',
  },
  {
    id: 'user-mgr-diyala',
    name: 'عمر عبدالرحمن',
    username: 'omar.diyala',
    email: 'omar.diyala@sda-sales.iq',
    role: 'sales_manager',
    province: 'ديالى',
    phone: '07804567890',
    teamOrRoute: 'مدير مبيعات فرع ديالى',
    active: true,
    password: '123456',
  },
  {
    id: 'user-mgr-tikrit',
    name: 'محمد ذياب',
    username: 'mohammed.tikrit',
    email: 'mohammed.tikrit@sda-sales.iq',
    role: 'sales_manager',
    province: 'تكريت',
    phone: '07802345678',
    teamOrRoute: 'مدير مبيعات فرع تكريت',
    active: true,
    password: '123456',
  },
  {
    id: 'user-mgr-anbar',
    name: 'محمد مخلف',
    username: 'mohammed.anbar',
    email: 'mohammed.anbar@sda-sales.iq',
    role: 'sales_manager',
    province: 'الأنبار',
    phone: '07803456789',
    teamOrRoute: 'مدير مبيعات فرع الأنبار',
    active: true,
    password: '123456',
  },
];

// كتالوج المنتجات والأوزان والأصناف (بدون أسعار)
export const INITIAL_PRODUCTS: Product[] = [
  // 1. قشطة
  { id: 'p-1', name: 'قشطة فاخرة 100 غم', category: 'قشطة', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: 'CRM-100', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-2', name: 'قشطة عائلية 250 غم', category: 'قشطة', unitWeightKg: 0.25, unitWeightInput: 250, weightUnit: 'g', code: 'CRM-250', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-1', name: 'قشطة وردية 90 غم', category: 'قشطة', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30014880', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-2', name: 'قشطة مربع اصفر 90 غم', category: 'قشطة', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30014876', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-3', name: 'قشطة 50 غم', category: 'قشطة', unitWeightKg: 0.05, unitWeightInput: 50, weightUnit: 'g', code: '30000709', unitsPerCarton: 40, createdAt: '2026-01-01' },
  { id: 'p-ex-4', name: 'قشطة ذهبية دائرية 90 غم', category: 'قشطة', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30014630', unitsPerCarton: 40, createdAt: '2026-01-01' },
  { id: 'p-ex-5', name: 'قشطة ذهبية دائرية 90غم', category: 'قشطة', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30014664', unitsPerCarton: 40, createdAt: '2026-01-01' },
  { id: 'p-ex-6', name: 'قشطة مربع بالعسل 100 غم', category: 'قشطة', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: '30007017', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-7', name: 'قشطة تتراباك 1 لتر', category: 'قشطة', unitWeightKg: 1.0, unitWeightInput: 1, weightUnit: 'kg', code: '30015147', unitsPerCarton: 12, createdAt: '2026-01-01' },
  { id: 'p-ex-8', name: 'قشطة تتراباك 1لتر', category: 'قشطة', unitWeightKg: 1.0, unitWeightInput: 1, weightUnit: 'kg', code: '30011211', unitsPerCarton: 12, createdAt: '2026-01-01' },
  { id: 'p-ex-9', name: 'قشطة تتراباك حيواني 200 غم', category: 'قشطة', unitWeightKg: 0.2, unitWeightInput: 200, weightUnit: 'g', code: '30015362', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-10', name: 'قشطة تتراباك 125 مل لون ازرق', category: 'قشطة', unitWeightKg: 0.125, unitWeightInput: 125, weightUnit: 'g', code: '30011859', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-11', name: 'قشطة تتراباك 200 مل لون ازرق', category: 'قشطة', unitWeightKg: 0.2, unitWeightInput: 200, weightUnit: 'g', code: '30015131', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-12', name: 'قشطة 190 غم', category: 'قشطة', unitWeightKg: 0.19, unitWeightInput: 190, weightUnit: 'g', code: '30014995', unitsPerCarton: 20, createdAt: '2026-01-01' },
  { id: 'p-ex-13', name: 'زبدة مبسترة 100 غم', category: 'قشطة', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: '30013325', unitsPerCarton: 16, createdAt: '2026-01-01' },
  { id: 'p-ex-14', name: 'قشطة مربع ذهبية 50 غم', category: 'قشطة', unitWeightKg: 0.05, unitWeightInput: 50, weightUnit: 'g', code: '30015325', unitsPerCarton: 48, createdAt: '2026-01-01' },

  // 2. جبن 1
  { id: 'p-3', name: 'جبن 1 بلدي قوالب 500 غم', category: 'جبن 1', unitWeightKg: 0.5, unitWeightInput: 500, weightUnit: 'g', code: 'CH1-500', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-15', name: 'جبن مسدمر مثلث 90 غم', category: 'جبن 1', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30015274', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-16', name: 'جبن مسدمر مستطيل 180 غم', category: 'جبن 1', unitWeightKg: 0.18, unitWeightInput: 180, weightUnit: 'g', code: '30015587', unitsPerCarton: 16, createdAt: '2026-01-01' },
  { id: 'p-ex-17', name: 'جبن شخاطه 90 غم', category: 'جبن 1', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30016201', unitsPerCarton: 32, createdAt: '2026-01-01' },
  { id: 'p-ex-18', name: 'جبن اليك 90 غم', category: 'جبن 1', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30016202', unitsPerCarton: 32, createdAt: '2026-01-01' },
  { id: 'p-ex-19', name: 'جبن امل 90 غم', category: 'جبن 1', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30014601', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-20', name: 'جبن بالكريم 100 غم -Fsl', category: 'جبن 1', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: '30007930', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-21', name: 'جبن بالكريم 90 غم -Fsl', category: 'جبن 1', unitWeightKg: 0.09, unitWeightInput: 90, weightUnit: 'g', code: '30016447', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-22', name: 'جبن اف اس ال 80 غم -Fsl', category: 'جبن 1', unitWeightKg: 0.08, unitWeightInput: 80, weightUnit: 'g', code: '30016918', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-23', name: 'جبن بيضوي 180 غم', category: 'جبن 1', unitWeightKg: 0.18, unitWeightInput: 180, weightUnit: 'g', code: '30015275', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-24', name: 'جبن انا 50 غم', category: 'جبن 1', unitWeightKg: 0.05, unitWeightInput: 50, weightUnit: 'g', code: '30001327', unitsPerCarton: 40, createdAt: '2026-01-01' },
  { id: 'p-ex-25', name: 'لبنه تركي 180 غم', category: 'جبن 1', unitWeightKg: 0.18, unitWeightInput: 180, weightUnit: 'g', code: '30013421', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-26', name: 'روجا 400 غم', category: 'جبن 1', unitWeightKg: 0.4, unitWeightInput: 400, weightUnit: 'g', code: '30011648', unitsPerCarton: 8, createdAt: '2026-01-01' },
  { id: 'p-ex-27', name: 'روجا 300 غم', category: 'جبن 1', unitWeightKg: 0.3, unitWeightInput: 300, weightUnit: 'g', code: '30001184', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-ex-28', name: 'جبن اماه 45 غم', category: 'جبن 1', unitWeightKg: 0.045, unitWeightInput: 45, weightUnit: 'g', code: '30015550', unitsPerCarton: 60, createdAt: '2026-01-01' },
  { id: 'p-ex-29', name: 'جبن اماه 200 غم', category: 'جبن 1', unitWeightKg: 0.2, unitWeightInput: 200, weightUnit: 'g', code: '30015552', unitsPerCarton: 18, createdAt: '2026-01-01' },
  { id: 'p-ex-30', name: 'جبن اماه 500 غم', category: 'جبن 1', unitWeightKg: 0.5, unitWeightInput: 500, weightUnit: 'g', code: '30016247', unitsPerCarton: 12, createdAt: '2026-01-01' },

  // 3. جبن ويلي
  { id: 'p-ex-31', name: 'ويلي بيضوي 100 غم', category: 'جبن ويلي', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: '30010664', unitsPerCarton: 40, createdAt: '2026-01-01' },
  { id: 'p-4', name: 'جبن ويلي مثلثات 120 غم', category: 'جبن ويلي', unitWeightKg: 0.12, unitWeightInput: 120, weightUnit: 'g', code: 'WILLY-TRI', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-5', name: 'جبن ويلي شرائح ومربعات 200 غم', category: 'جبن ويلي', unitWeightKg: 0.2, unitWeightInput: 200, weightUnit: 'g', code: 'WILLY-SQR', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 4. حليب بطل
  { id: 'p-6', name: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', unitWeightKg: 1.03, unitWeightInput: 1.03, weightUnit: 'kg', code: 'MILK-BOT-FULL', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-7', name: 'حليب بطل قليل الدسم 1 لتر', category: 'حليب بطل', unitWeightKg: 1.03, unitWeightInput: 1.03, weightUnit: 'kg', code: 'MILK-BOT-LOW', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 5. حليب باكيت
  { id: 'p-8', name: 'حليب باكيت نكهة شوكولاتة 200 مل', category: 'حليب باكيت', unitWeightKg: 0.21, unitWeightInput: 210, weightUnit: 'g', code: 'MILK-PKT-CHOC', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-9', name: 'حليب باكيت نكهة فراولة 200 مل', category: 'حليب باكيت', unitWeightKg: 0.21, unitWeightInput: 210, weightUnit: 'g', code: 'MILK-PKT-STR', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 6. جبن بيتزا
  { id: 'p-10', name: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', unitWeightKg: 1.0, unitWeightInput: 1, weightUnit: 'kg', code: 'PIZ-CH-1KG', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 7. دوغ
  { id: 'p-11', name: 'دوغ عيران منعش 500 مل', category: 'دوغ', unitWeightKg: 0.52, unitWeightInput: 520, weightUnit: 'g', code: 'DOGH-500', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 8. عصير
  { id: 'p-12', name: 'عصير برتقال طبيعي عائلي 1 لتر', category: 'عصير', unitWeightKg: 1.05, unitWeightInput: 1.05, weightUnit: 'kg', code: 'JUICE-OR-1L', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 9. لبن
  { id: 'p-13', name: 'لبن رائب كاسة 400 غم', category: 'لبن', unitWeightKg: 0.4, unitWeightInput: 400, weightUnit: 'g', code: 'LABAN-400', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-14', name: 'لبن رائب سطل عائلي 2 كغم', category: 'لبن', unitWeightKg: 2.0, unitWeightInput: 2, weightUnit: 'kg', code: 'LABAN-2KG', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 10. دانيت
  { id: 'p-15', name: 'دانيت شوكولاتة كلاسيك 100 غم', category: 'دانيت', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: 'DAN-CHOC', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-16', name: 'دانيت كراميل فاخر 100 غم', category: 'دانيت', unitWeightKg: 0.1, unitWeightInput: 100, weightUnit: 'g', code: 'DAN-CRM', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 11. حلويات
  { id: 'p-17', name: 'حلويات كاسترد ومهلبية 150 غم', category: 'حلويات', unitWeightKg: 0.15, unitWeightInput: 150, weightUnit: 'g', code: 'SWT-CUST', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 12. بيتزا جاهز وبركر ومقرمش
  { id: 'p-18', name: 'بيتزا جاهزة مجمدة ميني 4 حبات', category: 'بيتزا جاهز وبركر ومقرمش', unitWeightKg: 0.45, unitWeightInput: 450, weightUnit: 'g', code: 'FRZ-PIZ-4', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-19', name: 'بركر لحم بقري فاخر 8 قطع 800 غم', category: 'بيتزا جاهز وبركر ومقرمش', unitWeightKg: 0.8, unitWeightInput: 800, weightUnit: 'g', code: 'FRZ-BRG-800', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-20', name: 'مقرمش دجاج تندر 500 غم', category: 'بيتزا جاهز وبركر ومقرمش', unitWeightKg: 0.5, unitWeightInput: 500, weightUnit: 'g', code: 'FRZ-CRISP', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 13. صوصج
  { id: 'p-21', name: 'صوصج بقري مدخن 400 غم', category: 'صوصج', unitWeightKg: 0.4, unitWeightInput: 400, weightUnit: 'g', code: 'SAUS-400', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 14. خضراوات مجمدة و فنكر
  { id: 'p-22', name: 'خضراوات مشكلة مجمدة 800 غم', category: 'خضراوات مجمدة و فنكر', unitWeightKg: 0.8, unitWeightInput: 800, weightUnit: 'g', code: 'VEG-MIX-800', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-23', name: 'بطاطا فنكر ذهبية للقلي 1 كغم', category: 'خضراوات مجمدة و فنكر', unitWeightKg: 1.0, unitWeightInput: 1, weightUnit: 'kg', code: 'FRY-FNK-1KG', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 15. صلصات
  { id: 'p-24', name: 'صلصة مايونيز ثومية 300 غم', category: 'صلصات', unitWeightKg: 0.3, unitWeightInput: 300, weightUnit: 'g', code: 'SAU-GARL', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 16. منتجات بروتين
  { id: 'p-25', name: 'مشروب بروتين شوكولاتة 330 مل', category: 'منتجات بروتين', unitWeightKg: 0.35, unitWeightInput: 350, weightUnit: 'g', code: 'PROT-CHOC-330', unitsPerCarton: 24, createdAt: '2026-01-01' },
  { id: 'p-26', name: 'زبادي بروتين يوناني 200 غم', category: 'منتجات بروتين', unitWeightKg: 0.2, unitWeightInput: 200, weightUnit: 'g', code: 'PROT-YOG-200', unitsPerCarton: 24, createdAt: '2026-01-01' },

  // 17. منتج جديد
  { id: 'p-27', name: 'كريمة طبخ مركزة 500 مل', category: 'منتج جديد', unitWeightKg: 0.5, unitWeightInput: 500, weightUnit: 'g', code: 'NEW-COOK-CRM', unitsPerCarton: 24, createdAt: '2026-01-01' },
];

// سجلات الزيارات والجرد الميدانية الأولية (مدراء المبيعات في تكريت والأنبار وديالى)
export const INITIAL_VISITS: VisitRecord[] = [
  // 1. تكريت - زيارة ماركت البشير (عمر التكريتي)
  {
    id: 'vis-tk-101',
    customerName: 'ماركت البشير الكبير',
    ownerName: 'الحاج بشير الدوري',
    phone: '07705544332',
    storeType: 'مول',
    province: 'تكريت',
    managerId: 'user-mgr-tikrit',
    managerName: 'محمد ذياب',
    date: '2026-12-09',
    timestamp: '2026-12-09T09:30:00Z',
    items: [
      { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 150, unitWeightKg: 0.1, totalWeightKg: 15.0, unitsPerCarton: 24 },
      { productId: 'p-6', productName: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', qty: 80, unitWeightKg: 1.03, totalWeightKg: 82.4, unitsPerCarton: 24 },
      { productId: 'p-13', productName: 'لبن رائب كاسة 400 غم', category: 'لبن', qty: 65, unitWeightKg: 0.4, totalWeightKg: 26.0, unitsPerCarton: 24 },
      { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', qty: 20, unitWeightKg: 1.0, totalWeightKg: 20.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-ex-1', productName: 'قشطة وردية 90 غم', category: 'قشطة', reason: 'نفاد الكمية من المخزن الفرعي للمحل بسبب ارتفاع الطلب' },
      { productId: 'p-15', productName: 'دانيت شوكولاتة كلاسيك 100 غم', category: 'دانيت', reason: 'تأخر وصول التجهيز الصباحي من الموزع' },
    ],
    totalWeightKg: 143.4,
    totalItemsCount: 315,
    notes: 'تم جرد ثلاجة الألبان والجبن، وتوفر القشطة والحليب بكميات جيدة مناسبة لذروة التسوق اليومي.',
    createdAt: '2026-12-09T09:35:00Z',
  },

  // 2. تكريت - أسواق دجلة الحديثة (عمر التكريتي)
  {
    id: 'vis-tk-102',
    customerName: 'أسواق دجلة الحديثة',
    ownerName: 'أبو فهد الجبوري',
    phone: '07716655443',
    storeType: 'مفرد',
    province: 'تكريت',
    managerId: 'user-mgr-tikrit',
    managerName: 'محمد ذياب',
    date: '2026-12-08',
    timestamp: '2026-12-08T14:10:00Z',
    items: [
      { productId: 'p-ex-1', productName: 'قشطة وردية 90 غم', category: 'قشطة', qty: 120, unitWeightKg: 0.09, totalWeightKg: 10.8, unitsPerCarton: 24 },
      { productId: 'p-4', productName: 'جبن ويلي مثلثات 120 غم', category: 'جبن ويلي', qty: 70, unitWeightKg: 0.12, totalWeightKg: 8.4, unitsPerCarton: 24 },
      { productId: 'p-14', productName: 'لبن رائب سطل عائلي 2 كغم', category: 'لبن', qty: 24, unitWeightKg: 2.0, totalWeightKg: 48.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-19', productName: 'بركر لحم بقري فاخر 8 قطع 800 غم', category: 'بيتزا جاهز وبركر ومقرمش', reason: 'عدم توفر مساحة كافية في مجمدة المحل حالياً' },
      { productId: 'p-8', productName: 'حليب باكيت نكهة شوكولاتة 200 مل', category: 'حليب باكيت', reason: 'انتهاء المخزون لدى الزبون منذ يومين' },
    ],
    totalWeightKg: 67.2,
    totalItemsCount: 214,
    notes: 'المحل يحتاج متابعة تزويد إضافي لسطل اللبن العائلي نظراً للإقبال العالي.',
    createdAt: '2026-12-08T14:15:00Z',
  },

  // 3. تكريت - سوبرماركت القادسية المركزي (عمر التكريتي)
  {
    id: 'vis-tk-103',
    customerName: 'سوبرماركت القادسية المركزي',
    ownerName: 'سعد التكريتي',
    phone: '07727766554',
    storeType: 'جملة',
    province: 'تكريت',
    managerId: 'user-mgr-tikrit',
    managerName: 'محمد ذياب',
    date: '2026-12-09',
    timestamp: '2026-12-09T08:45:00Z',
    items: [
      { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 45, unitWeightKg: 0.1, totalWeightKg: 4.5, unitsPerCarton: 24 },
      { productId: 'p-6', productName: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', qty: 32, unitWeightKg: 1.03, totalWeightKg: 32.96, unitsPerCarton: 24 },
      { productId: 'p-13', productName: 'لبن رائب كاسة 400 غم', category: 'لبن', qty: 28, unitWeightKg: 0.4, totalWeightKg: 11.2, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-23', productName: 'بطاطا فنكر ذهبية للقلي 1 كغم', category: 'خضراوات مجمدة و فنكر', reason: 'صيانة في ثلاجة العرض المخصصة للمجمدات' },
    ],
    totalWeightKg: 48.66,
    totalItemsCount: 105,
    notes: 'المخزون المتوفر في المحل كافٍ حالياً من الشحنة السابقة وسيتم إعادة الجرد بعد غد.',
    createdAt: '2026-12-09T08:50:00Z',
  },

  // 4. الأنبار - مركز تسوق الرمادي هايبر (زياد الدليمي)
  {
    id: 'vis-an-201',
    customerName: 'مركز تسوق الرمادي هايبر',
    ownerName: 'عصام الكبيسي',
    phone: '07801122334',
    storeType: 'مول',
    province: 'الأنبار',
    managerId: 'user-mgr-anbar',
    managerName: 'محمد مخلف',
    date: '2026-12-09',
    timestamp: '2026-12-09T10:15:00Z',
    items: [
      { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 200, unitWeightKg: 0.1, totalWeightKg: 20.0, unitsPerCarton: 24 },
      { productId: 'p-3', productName: 'جبن 1 بلدي قوالب 500 غم', category: 'جبن 1', qty: 50, unitWeightKg: 0.5, totalWeightKg: 25.0, unitsPerCarton: 24 },
      { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', qty: 40, unitWeightKg: 1.0, totalWeightKg: 40.0, unitsPerCarton: 24 },
      { productId: 'p-14', productName: 'لبن رائب سطل عائلي 2 كغم', category: 'لبن', qty: 70, unitWeightKg: 2.0, totalWeightKg: 140.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-11', productName: 'دوغ عيران منعش 500 مل', category: 'دوغ', reason: 'الزبون لم يطلب الصنف خلال الأسبوع الحالي' },
      { productId: 'p-25', productName: 'مشروب بروتين شوكولاتة 330 مل', category: 'منتجات بروتين', reason: 'صنف جديد لم يُدرج بعد في رف العرض' },
    ],
    totalWeightKg: 225.0,
    totalItemsCount: 360,
    notes: 'توفر ممتاز لجميع الأصناف الأساسية، وقسم الألبان منظم بشكل ممتاز داخل المول.',
    createdAt: '2026-12-09T10:20:00Z',
  },

  // 5. الأنبار - سوبرماركت الفلوجة سنتر (زياد الدليمي)
  {
    id: 'vis-an-202',
    customerName: 'سوبرماركت الفلوجة سنتر',
    ownerName: 'عمر العيساوي',
    phone: '07803344556',
    storeType: 'جملة',
    province: 'الأنبار',
    managerId: 'user-mgr-anbar',
    managerName: 'محمد مخلف',
    date: '2026-12-09',
    timestamp: '2026-12-09T11:45:00Z',
    items: [
      { productId: 'p-ex-2', productName: 'قشطة مربع اصفر 90 غم', category: 'قشطة', qty: 160, unitWeightKg: 0.09, totalWeightKg: 14.4, unitsPerCarton: 24 },
      { productId: 'p-ex-15', productName: 'جبن مسدمر مثلث 90 غم', category: 'جبن 1', qty: 100, unitWeightKg: 0.09, totalWeightKg: 9.0, unitsPerCarton: 24 },
      { productId: 'p-6', productName: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', qty: 100, unitWeightKg: 1.03, totalWeightKg: 103.0, unitsPerCarton: 24 },
      { productId: 'p-18', productName: 'بيتزا جاهزة مجمدة ميني 4 حبات', category: 'بيتزا جاهز وبركر ومقرمش', qty: 40, unitWeightKg: 0.45, totalWeightKg: 18.0, unitsPerCarton: 24 },
      { productId: 'p-23', productName: 'بطاطا فنكر ذهبية للقلي 1 كغم', category: 'خضراوات مجمدة و فنكر', qty: 30, unitWeightKg: 1.0, totalWeightKg: 30.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-ex-26', productName: 'روجا 400 غم', category: 'جبن 1', reason: 'تم بيع كامل الدفعة في وقت مبكر لتجار التجزئة' },
      { productId: 'p-12', productName: 'عصير برتقال طبيعي عائلي 1 لتر', category: 'عصير', reason: 'التركيز حالياً على الأصناف المبردة في المخزن' },
    ],
    totalWeightKg: 174.4,
    totalItemsCount: 430,
    notes: 'الجرد مكتمل، وتم تدقيق ثلاجات المجمدات والأجبان في قسم الجملة.',
    createdAt: '2026-12-09T11:50:00Z',
  },

  // 6. ديالى - أسواق بعقوبة سيتي سنتر (حيدر الخالدي)
  {
    id: 'vis-dy-301',
    customerName: 'أسواق بعقوبة سيتي سنتر',
    ownerName: 'سلام التميمي',
    phone: '07709988776',
    storeType: 'مول',
    province: 'ديالى',
    managerId: 'user-mgr-diyala',
    managerName: 'عمر عبدالرحمن',
    date: '2026-12-09',
    timestamp: '2026-12-09T11:00:00Z',
    items: [
      { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 180, unitWeightKg: 0.1, totalWeightKg: 18.0, unitsPerCarton: 24 },
      { productId: 'p-5', productName: 'جبن ويلي شرائح ومربعات 200 غم', category: 'جبن ويلي', qty: 120, unitWeightKg: 0.2, totalWeightKg: 24.0, unitsPerCarton: 24 },
      { productId: 'p-ex-26', productName: 'روجا 400 غم', category: 'جبن 1', qty: 40, unitWeightKg: 0.4, totalWeightKg: 16.0, unitsPerCarton: 8 },
      { productId: 'p-6', productName: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', qty: 100, unitWeightKg: 1.03, totalWeightKg: 103.0, unitsPerCarton: 24 },
      { productId: 'p-12', productName: 'عصير برتقال طبيعي عائلي 1 لتر', category: 'عصير', qty: 80, unitWeightKg: 1.05, totalWeightKg: 84.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-21', productName: 'صوصج بقري مدخن 400 غم', category: 'صوصج', reason: 'انقطاع مؤقت في سلسلة التجهيز لهذا الأسبوع' },
      { productId: 'p-24', productName: 'صلصة مايونيز ثومية 300 غم', category: 'صلصات', reason: 'انتظار جرد نهاية الشهر قبل إعادة الطلب' },
    ],
    totalWeightKg: 245.0,
    totalItemsCount: 520,
    notes: 'كميات الألبان والعصير والمربعات متوفرة بالكامل وجيدة للمستهلكين في بعقوبة.',
    createdAt: '2026-12-09T11:05:00Z',
  },

  // 7. ديالى - ماركت بساتين ديالى الغذائي (حيدر الخالدي)
  {
    id: 'vis-dy-302',
    customerName: 'ماركت بساتين ديالى الغذائي',
    ownerName: 'أبو سيف الزيدي',
    phone: '07718899001',
    storeType: 'مفرد',
    province: 'ديالى',
    managerId: 'user-mgr-diyala',
    managerName: 'عمر عبدالرحمن',
    date: '2026-12-08',
    timestamp: '2026-12-08T15:20:00Z',
    items: [
      { productId: 'p-ex-3', productName: 'قشطة 50 غم', category: 'قشطة', qty: 140, unitWeightKg: 0.05, totalWeightKg: 7.0, unitsPerCarton: 40 },
      { productId: 'p-11', productName: 'دوغ عيران منعش 500 مل', category: 'دوغ', qty: 120, unitWeightKg: 0.52, totalWeightKg: 62.4, unitsPerCarton: 24 },
      { productId: 'p-15', productName: 'دانيت شوكولاتة كلاسيك 100 غم', category: 'دانيت', qty: 100, unitWeightKg: 0.1, totalWeightKg: 10.0, unitsPerCarton: 24 },
    ],
    unavailableItems: [
      { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', reason: 'عدم وجود طلب محلي على العبوات الكبيرة في المحل' },
    ],
    totalWeightKg: 79.4,
    totalItemsCount: 360,
    notes: 'توفر ممتاز لمشروب الدوغ ومنتجات دانيت والقشطة الصغيرة.',
    createdAt: '2026-12-08T15:25:00Z',
  },
];

const DEFAULT_MATRIX_ROWS = DEFAULT_CATEGORIES.map((category, idx) => ({
  id: `row-cat-${idx + 1}`,
  productName: category,
  category,
}));

export const INITIAL_FIELD_REPORTS: FieldVisitReport[] = [
  {
    id: 'fvr-tikrit-01',
    title: 'تقرير الجولة الميدانية — خط مركز تكريت والقادسية',
    province: 'تكريت',
    routeName: 'حي القادسية — شارع الأطباء',
    date: '2026-12-09',
    authorId: 'user-mgr-tikrit',
    authorName: 'محمد ذياب',
    reportedStoreCount: 4,
    useAutoStoreCount: true,
    activities: [
      'إعادة تفعيل زبونين متوقفين منذ أكثر من شهر عبر تحصيل فاتورة أولى لمنتجات القشطة واللبن.',
      'ترتيب واجهة الثلاجة الأمامية في ماركت البشير الكبير وإبراز أصناف الجبن 1 والحليب البطل.',
      'توجيه البائعين على البيع التركيبي (قشطة + جبن 1) لزيادة متوسط الفاتورة.',
    ],
    threats: [
      'وجود عروض سعرية قوية من شركة منافسة على القشطة 90 غم واللبن بخصم 5% نقداً.',
      'تقديم بيع بالآجل لمدة 21 يوماً من قبل موزعين منافسين في حي القادسية.',
      'رصد 6 عبوات قريبة الانتهاء في أسواق دجلة الحديثة تحتاج متابعة استبدال.',
    ],
    recommendations: [
      'طرح عرض بونص (12 + 1) على القشطة 90 غم وجبن 1 لمدة 10 أيام لمواجهة المنافسة.',
      'اعتماد استبدال فوري للعبوات القريبة من الانتهاء في أسواق دجلة الحديثة الأسبوع القادم.',
      'متابعة أسبوعية لأسواق الزهراء لضمان عدم فقدان حصة الرف في ثلاجة الألبان.',
    ],
    stores: [
      {
        id: 'st-tk-1',
        storeName: 'ماركت البشير الكبير',
        note: 'فاتورة مدفوعة نقداً + ترتيب ثلاجة ممتاز',
        hasOrderOrInvoice: true,
        isReactivated: false,
        hasReturnsOrCompetition: false,
        visitDate: '2026-12-09',
        storeType: 'مول',
        ownerName: 'الحاج بشير الدوري',
        phone: '07705544332',
        activities: [
          'ترتيب واجهة الثلاجة الأمامية وإبراز أصناف الجبن 1 والحليب البطل.',
          'تحصيل فاتورة نقدية وتوجيه البائعين على البيع التركيبي (قشطة + جبن 1).',
        ],
        threats: [
          'عروض سعرية منافسة على القشطة 90 غم واللبن بخصم 5% نقداً.',
        ],
        recommendations: [
          'طرح عرض بونص (12 + 1) على القشطة 90 غم وجبن 1 لمدة 10 أيام.',
        ],
        availableItems: [
          { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 150, unitWeightKg: 0.1, totalWeightKg: 15.0, unitsPerCarton: 24 },
          { productId: 'p-6', productName: 'حليب بطل كامل الدسم 1 لتر', category: 'حليب بطل', qty: 80, unitWeightKg: 1.03, totalWeightKg: 82.4, unitsPerCarton: 24 },
          { productId: 'p-13', productName: 'لبن رائب كاسة 400 غم', category: 'لبن', qty: 65, unitWeightKg: 0.4, totalWeightKg: 26.0, unitsPerCarton: 24 },
        ],
        unavailableItems: [
          { productId: 'p-ex-1', productName: 'قشطة وردية 90 غم', category: 'قشطة', reason: 'نفاد الكمية من المخزن الفرعي للمحل' },
        ],
      },
      {
        id: 'st-tk-2',
        storeName: 'أسواق دجلة الحديثة',
        note: 'يوجد 6 قطع قشطة قريبة الانتهاء للمتابعة',
        hasOrderOrInvoice: true,
        isReactivated: true,
        hasReturnsOrCompetition: true,
        visitDate: '2026-12-09',
        storeType: 'مفرد',
        ownerName: 'أبو فهد الجبوري',
        phone: '07716655443',
        activities: [
          'إعادة تفعيل المحل وتحصيل فاتورة أولى لمنتجات القشطة واللبن.',
        ],
        threats: [
          'رصد 6 عبوات قريبة الانتهاء تحتاج متابعة استبدال ومنافسة بالآجل 21 يوماً.',
        ],
        recommendations: [
          'اعتماد استبدال فوري للعبوات القريبة من الانتهاء الأسبوع القادم.',
        ],
        availableItems: [
          { productId: 'p-3', productName: 'جبن 1 بلدي قوالب 500 غم', category: 'جبن 1', qty: 40, unitWeightKg: 0.5, totalWeightKg: 20.0, unitsPerCarton: 24 },
          { productId: 'p-11', productName: 'دوغ عيران منعش 500 مل', category: 'دوغ', qty: 50, unitWeightKg: 0.52, totalWeightKg: 26.0, unitsPerCarton: 24 },
        ],
        unavailableItems: [
          { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', reason: 'تأخر وصول التجهيز من الموزع' },
        ],
      },
      {
        id: 'st-tk-3',
        storeName: 'سوبرماركت القادسية',
        note: 'منافسة سعرية في القشطة واللبن',
        hasOrderOrInvoice: false,
        isReactivated: false,
        hasReturnsOrCompetition: true,
        visitDate: '2026-12-09',
        storeType: 'مفرد',
        ownerName: 'أحمد القيسي',
        phone: '07812233445',
        activities: [
          'مراجعة واجهة الألبان وترتيب أصناف جبن 1 وحليب بطل.',
        ],
        threats: [
          'عروض بيع بالآجل لمدة 21 يوماً من قبل موزعين منافسين في حي القادسية.',
        ],
        recommendations: [
          'تزويد المندوب بعرض دعم سعري مؤقت لاستعادة حصة القشطة واللبن.',
        ],
        availableItems: [
          { productId: 'p-4', productName: 'جبن ويلي مثلثات 120 غم', category: 'جبن ويلي', qty: 45, unitWeightKg: 0.12, totalWeightKg: 5.4, unitsPerCarton: 24 },
        ],
        unavailableItems: [
          { productId: 'p-15', productName: 'دانيت شوكولاتة كلاسيك 100 غم', category: 'دانيت', reason: 'عدم وجود مساحة كافية في الثلاجة / البراد' },
        ],
      },
      {
        id: 'st-tk-4',
        storeName: 'أسواق الزهراء',
        note: 'إعادة تفعيل وتحصيل طلب جديد للألبان والعصائر',
        hasOrderOrInvoice: true,
        isReactivated: true,
        hasReturnsOrCompetition: false,
        visitDate: '2026-12-09',
        storeType: 'جملة',
        ownerName: 'سلام التكريتي',
        phone: '07709988776',
        activities: [
          'إعادة تفعيل الزبون وتحصيل طلب جديد متكامل للألبان والعصائر.',
        ],
        threats: [
          'منافسة في مساحات ثلاجة الألبان قرب مدخل المحل.',
        ],
        recommendations: [
          'متابعة أسبوعية لأسواق الزهراء لضمان عدم فقدان حصة الرف في ثلاجة الألبان.',
        ],
        availableItems: [
          { productId: 'p-12', productName: 'عصير برتقال طبيعي عائلي 1 لتر', category: 'عصير', qty: 60, unitWeightKg: 1.05, totalWeightKg: 63.0, unitsPerCarton: 24 },
          { productId: 'p-14', productName: 'لبن رائب سطل عائلي 2 كغم', category: 'لبن', qty: 24, unitWeightKg: 2.0, totalWeightKg: 48.0, unitsPerCarton: 24 },
        ],
        unavailableItems: [],
      },
    ],
    matrixRows: DEFAULT_MATRIX_ROWS,
    matrixCells: {
      'row-cat-1__st-tk-1': 'available',
      'row-cat-1__st-tk-2': 'shortage',
      'row-cat-1__st-tk-3': 'shortage',
      'row-cat-1__st-tk-4': 'ordered',
      'row-cat-2__st-tk-1': 'available',
      'row-cat-2__st-tk-2': 'ordered',
      'row-cat-2__st-tk-3': 'available',
      'row-cat-2__st-tk-4': 'ordered',
      'row-cat-3__st-tk-1': 'available',
      'row-cat-3__st-tk-2': 'available',
      'row-cat-3__st-tk-3': 'unavailable',
      'row-cat-3__st-tk-4': 'available',
      'row-cat-4__st-tk-1': 'ordered',
      'row-cat-4__st-tk-2': 'available',
      'row-cat-4__st-tk-3': 'available',
      'row-cat-4__st-tk-4': 'ordered',
      'row-cat-6__st-tk-1': 'available',
      'row-cat-6__st-tk-2': 'unavailable',
      'row-cat-6__st-tk-3': 'available',
      'row-cat-6__st-tk-4': 'shortage',
      'row-cat-9__st-tk-1': 'available',
      'row-cat-9__st-tk-2': 'available',
      'row-cat-9__st-tk-3': 'ordered',
      'row-cat-9__st-tk-4': 'ordered',
      'row-cat-10__st-tk-1': 'shortage',
      'row-cat-10__st-tk-2': 'available',
      'row-cat-10__st-tk-3': 'unavailable',
      'row-cat-10__st-tk-4': 'available',
    },
    photos: [],
    createdAt: '2026-12-09T10:30:00Z',
    updatedAt: '2026-12-09T10:30:00Z',
  },
  {
    id: 'fvr-diyala-01',
    title: 'تقرير جولة أسواق مركز بعقوبة والخالص',
    province: 'ديالى',
    routeName: 'شارع الطابو — سوق بعقوبة المركزي',
    date: '2026-12-09',
    authorId: 'user-mgr-diyala',
    authorName: 'عمر عبدالرحمن',
    reportedStoreCount: 3,
    useAutoStoreCount: true,
    activities: [
      'توسيع مساحة العرض لمنتجات العصائر والدوغ في أسواق بعقوبة سيتي سنتر.',
      'تحصيل طلبية متكاملة من ماركت بساتين ديالى لأصناف الدوغ والقشطة 50 غم.',
    ],
    threats: [
      'تراجع حصة الرف لصنف الصوصج في سيتي سنتر بسبب انقطاع التجهيز المؤقت.',
      'منافسة واضحة في أسعار جبن البيتزا 1 كغم من منتجات محلية.',
    ],
    recommendations: [
      'تعزيز المخزون الأسبوعي من الصوصج والصلصات قبل عطلة نهاية الأسبوع.',
      'تزويد المندوبين بمواد ترويجية لجبن البيتزا والحليب البطل.',
    ],
    stores: [
      {
        id: 'st-dy-1',
        storeName: 'أسواق بعقوبة سيتي سنتر',
        note: 'طلب تعويض نقص الصوصج والمايونيز',
        hasOrderOrInvoice: true,
        isReactivated: false,
        hasReturnsOrCompetition: true,
        visitDate: '2026-12-09',
        storeType: 'مول',
        ownerName: 'كريم العزاوي',
        phone: '07708877665',
        activities: [
          'توسيع مساحة العرض لمنتجات العصائر والدوغ داخل البراد المركزي.',
        ],
        threats: [
          'تراجع حصة الرف لصنف الصوصج بسبب انقطاع التجهيز المؤقت.',
        ],
        recommendations: [
          'تعزيز المخزون الأسبوعي من الصوصج والصلصات قبل عطلة نهاية الأسبوع.',
        ],
        availableItems: [
          { productId: 'p-12', productName: 'عصير برتقال طبيعي عائلي 1 لتر', category: 'عصير', qty: 90, unitWeightKg: 1.05, totalWeightKg: 94.5, unitsPerCarton: 24 },
          { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', qty: 35, unitWeightKg: 1.0, totalWeightKg: 35.0, unitsPerCarton: 24 },
        ],
        unavailableItems: [
          { productId: 'p-21', productName: 'صوصج بقري مدخن 400 غم', category: 'صوصج', reason: 'انقطاع مؤقت في التجهيز' },
        ],
      },
      {
        id: 'st-dy-2',
        storeName: 'ماركت بساتين ديالى',
        note: 'طلبية دوغ وقشطة جديدة',
        hasOrderOrInvoice: true,
        isReactivated: true,
        hasReturnsOrCompetition: false,
        visitDate: '2026-12-09',
        storeType: 'مفرد',
        ownerName: 'حسن الجبوري',
        phone: '07801122334',
        activities: [
          'تحصيل طلبية متكاملة لأصناف الدوغ والقشطة 50 غم وإعادة تفعيل الزبون.',
        ],
        threats: [
          'تأخر جدول التوصيل الصباحي يوم الأحد.',
        ],
        recommendations: [
          'إدراج المحل ضمن خط التجهيز المبكر يومي الأحد والأربعاء.',
        ],
        availableItems: [
          { productId: 'p-ex-3', productName: 'قشطة 50 غم', category: 'قشطة', qty: 120, unitWeightKg: 0.05, totalWeightKg: 6.0, unitsPerCarton: 40 },
          { productId: 'p-11', productName: 'دوغ عيران منعش 500 مل', category: 'دوغ', qty: 48, unitWeightKg: 0.52, totalWeightKg: 24.96, unitsPerCarton: 24 },
        ],
        unavailableItems: [],
      },
      {
        id: 'st-dy-3',
        storeName: 'سوبرماركت الخالص الكبير',
        note: 'منافسة سعرية على جبن البيتزا',
        hasOrderOrInvoice: false,
        isReactivated: false,
        hasReturnsOrCompetition: true,
        visitDate: '2026-12-09',
        storeType: 'مفرد',
        ownerName: 'مؤيد الخالصي',
        phone: '07719988775',
        activities: [
          'مراجعة ثلاجة الأجبان ومناقشة خطة البيع للأسبوع القادم.',
        ],
        threats: [
          'منافسة واضحة في أسعار جبن البيتزا 1 كغم من منتجات محلية.',
        ],
        recommendations: [
          'تزويد المندوبين بمواد ترويجية لجبن البيتزا والحليب البطل.',
        ],
        availableItems: [
          { productId: 'p-1', productName: 'قشطة فاخرة 100 غم', category: 'قشطة', qty: 72, unitWeightKg: 0.1, totalWeightKg: 7.2, unitsPerCarton: 24 },
        ],
        unavailableItems: [
          { productId: 'p-10', productName: 'جبن بيتزا موزاريلا مبشور 1 كغم', category: 'جبن بيتزا', reason: 'عدم طلب الزبون للصنف خلال هذه الفترة' },
        ],
      },
    ],
    matrixRows: DEFAULT_MATRIX_ROWS,
    matrixCells: {
      'row-cat-1__st-dy-1': 'available',
      'row-cat-1__st-dy-2': 'ordered',
      'row-cat-1__st-dy-3': 'available',
      'row-cat-6__st-dy-1': 'available',
      'row-cat-6__st-dy-2': 'unavailable',
      'row-cat-6__st-dy-3': 'shortage',
      'row-cat-7__st-dy-1': 'available',
      'row-cat-7__st-dy-2': 'ordered',
      'row-cat-7__st-dy-3': 'available',
      'row-cat-13__st-dy-1': 'unavailable',
      'row-cat-13__st-dy-2': 'available',
      'row-cat-13__st-dy-3': 'shortage',
    },
    photos: [],
    createdAt: '2026-12-09T11:20:00Z',
    updatedAt: '2026-12-09T11:20:00Z',
  },
];

