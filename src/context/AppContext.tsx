import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  reauthenticateWithCredential,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User as FirebaseAuthUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  FIREBASE_DATABASE_ID,
  type FirestoreConnectionStatus,
  handleFirestoreError,
  isValidUsernameFormat,
  OperationType,
  resolveLoginIdentifier,
  secondaryAuth,
  sha256Hex,
  testConnection,
  toAuthEmail,
  toSafeFirestoreId,
} from '../firebase';
import {
  DEFAULT_CATEGORIES,
  FieldVisitReport,
  FilterState,
  Product,
  Province,
  User,
  UserRole,
  VisitRecord,
} from '../types';
import {
  buildFirestoreUserPayload,
  formatUserMutationError,
  resolveDisplayedPassword,
} from '../utils/authLogic';
import { scopeFieldReportsByUser } from '../utils/fieldVisitLogic';
import { scopeUsersByUser, scopeVisitsByUser } from '../utils/visitLogic';
import {
  INITIAL_FIELD_REPORTS,
  INITIAL_PRODUCTS,
  INITIAL_USERS,
  INITIAL_VISITS,
} from '../data/mockData';
import {
  dedupeInFlight,
  RequestTimeoutError,
  withTimeout,
} from '../utils/performanceUtils';

export interface CreateUserInput extends Omit<User, 'id'> {
  password?: string;
}

export interface UpdateUserInput extends User {
  password?: string;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
}

interface AppContextType {
  isLoadingAuth: boolean;
  isAuthInitialized: boolean;
  isFirestoreMissing: boolean;
  isFirestoreRulesMissing: boolean;
  isCatalogRulesPending: boolean;
  isUserRulesPending: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  refreshAuthStatus: () => Promise<FirestoreConnectionStatus | null>;
  isAuthenticated: boolean;
  currentUser: User | null;
  login: (username: string, password: string) => Promise<ActionResult>;
  bootstrapAuth: (passwords: Record<string, string>) => Promise<ActionResult>;
  logout: () => Promise<void>;

  users: User[];
  scopedUsers: User[];
  addUser: (user: CreateUserInput) => Promise<ActionResult>;
  updateUser: (user: UpdateUserInput) => Promise<ActionResult>;
  deleteUser: (id: string) => Promise<ActionResult>;

  categories: string[];
  addCategory: (category: string) => Promise<void>;

  products: Product[];
  addProduct: (product: Omit<Product, 'id' | 'createdAt'>) => Promise<Product | null>;
  updateProduct: (product: Product) => Promise<ActionResult>;
  deleteProduct: (id: string) => Promise<ActionResult>;
  importProducts: (productsList: Product[]) => Promise<ActionResult>;

  visits: VisitRecord[];
  scopedVisits: VisitRecord[];
  isInitialDataLoaded: boolean;
  visitsLimit: number;
  hasMoreVisits: boolean;
  loadMoreVisits: () => void;
  addVisit: (visit: Omit<VisitRecord, 'id' | 'createdAt'>) => Promise<VisitRecord | null>;
  updateVisit: (visit: VisitRecord) => Promise<ActionResult>;
  deleteVisit: (id: string) => Promise<ActionResult>;
  clearAllVisits: () => Promise<ActionResult>;

  fieldReports: FieldVisitReport[];
  scopedFieldReports: FieldVisitReport[];
  saveFieldReport: (
    report: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'>,
    existingId?: string
  ) => Promise<{ ok: boolean; report?: FieldVisitReport; error?: string }>;
  deleteFieldReport: (id: string) => Promise<ActionResult>;

  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  resetFilters: () => void;

  theme: 'light' | 'dark';
  toggleTheme: () => void;

  resetToDefaultData: () => Promise<void>;
}

const defaultFilters: FilterState = {
  province: 'all',
  dateFilter: 'all',
  managerId: '',
  storeType: 'all',
  category: '',
  searchQuery: '',
};

const VALID_PROVINCES: Province[] = ['تكريت', 'الأنبار', 'ديالى'];
const VALID_STORE_TYPES = ['جملة', 'مفرد', 'مول'] as const;

function normalizeDateYYYYMMDD(raw?: string): string {
  const s = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
}

function normalizeProvince(raw?: string): Province {
  return VALID_PROVINCES.includes(raw as Province) ? (raw as Province) : 'تكريت';
}

function normalizeStoreType(raw?: string): 'جملة' | 'مفرد' | 'مول' {
  return (VALID_STORE_TYPES as readonly string[]).includes(raw || '')
    ? (raw as 'جملة' | 'مفرد' | 'مول')
    : 'مفرد';
}

function sanitizeUsername(raw: string): string {
  return (raw || '').trim().toLowerCase();
}

function timestampToIso(val: unknown): string {
  if (typeof val === 'string' && val) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as any).toDate === 'function') {
    return ((val as any).toDate() as Date).toISOString();
  }
  return new Date().toISOString();
}

function isPermissionDeniedError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code || '');
  const msg = error instanceof Error ? error.message : String(error || '');
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function buildVisitWritePayload(
  id: string,
  visit: Omit<VisitRecord, 'id' | 'createdAt'> & { authorUid: string },
  isCreate: boolean
) {
  const base: Record<string, unknown> = {
    id,
    customerName: String(visit.customerName || 'محل').trim().slice(0, 160),
    ownerName: String(visit.ownerName || '').trim().slice(0, 120),
    phone: String(visit.phone || '').trim().slice(0, 40),
    storeType: normalizeStoreType(visit.storeType),
    customerGrade: ['ممتاز', 'جيد', 'جديد'].includes(visit.customerGrade || '') ? visit.customerGrade : 'جيد',
    province: normalizeProvince(visit.province),
    managerId: String(visit.managerId || visit.authorUid).trim().slice(0, 128),
    managerName: String(visit.managerName || 'مدير المبيعات').trim().slice(0, 120),
    authorUid: visit.authorUid,
    date: normalizeDateYYYYMMDD(visit.date),
    timestamp: String(visit.timestamp || new Date().toISOString()).slice(0, 64),
    items: (visit.items || []).slice(0, 100),
    unavailableItems: (visit.unavailableItems || []).slice(0, 100),
    visitPhotos: (visit.visitPhotos || []).slice(0, 5),
    availablePhotos: (visit.availablePhotos || []).slice(0, 5),
    unavailablePhotos: (visit.unavailablePhotos || []).slice(0, 5),
    totalWeightKg: Math.max(0, Number(visit.totalWeightKg) || 0),
    totalItemsCount: Math.max(0, Number(visit.totalItemsCount) || 0),
    notes: String(visit.notes || '').trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

function buildFieldReportWritePayload(
  id: string,
  report: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt'>,
  authorUid: string,
  isCreate: boolean
) {
  const base: Record<string, unknown> = {
    id,
    title: String(report.title || 'تقرير جولة ميدانية').trim().slice(0, 200),
    province: normalizeProvince(report.province),
    routeName: String(report.routeName || '').trim().slice(0, 160),
    date: normalizeDateYYYYMMDD(report.date),
    authorId: String(report.authorId || authorUid).trim().slice(0, 128),
    authorUid,
    authorName: String(report.authorName || 'مدير المبيعات').trim().slice(0, 120),
    reportedStoreCount: Math.max(0, Math.min(200, Number(report.reportedStoreCount) || 0)),
    useAutoStoreCount: Boolean(report.useAutoStoreCount),
    activities: (report.activities || []).map((s) => String(s).trim().slice(0, 500)).filter(Boolean).slice(0, 40),
    threats: (report.threats || []).map((s) => String(s).trim().slice(0, 500)).filter(Boolean).slice(0, 40),
    recommendations: (report.recommendations || []).map((s) => String(s).trim().slice(0, 500)).filter(Boolean).slice(0, 40),
    stores: (report.stores || []).slice(0, 30),
    matrixRows: (report.matrixRows || []).slice(0, 50),
    matrixCells: report.matrixCells || {},
    photos: (report.photos || []).slice(0, 10),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

function buildProductWritePayload(
  id: string,
  product: Omit<Product, 'id' | 'createdAt'> & { active?: boolean },
  createdBy: string,
  isCreate: boolean
) {
  const base: Record<string, unknown> = {
    id,
    name: String(product.name || '').trim().slice(0, 160),
    category: String(product.category || DEFAULT_CATEGORIES[0]).trim().slice(0, 100),
    unitWeightKg: Math.max(0, Math.min(10000, Number(product.unitWeightKg) || 0)),
    unitWeightInput: Math.max(0, Math.min(1000000, Number(product.unitWeightInput) || 0)),
    weightUnit: product.weightUnit === 'kg' ? 'kg' : 'g',
    code: String(product.code || '').trim().slice(0, 80),
    unitsPerCarton: Math.max(1, Math.min(10000, Number(product.unitsPerCarton) || 24)),
    isCustom: Boolean(product.isCustom),
    active: product.active !== false,
    createdBy,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAuthInitialized, setIsAuthInitialized] = useState<boolean>(false);
  const [isFirestoreMissing, setIsFirestoreMissing] = useState<boolean>(false);
  const [isFirestoreRulesMissing, setIsFirestoreRulesMissing] = useState<boolean>(false);
  const [isCatalogRulesPending, setIsCatalogRulesPending] = useState<boolean>(false);
  const [isUserRulesPending, setIsUserRulesPending] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isInitialDataLoaded, setIsInitialDataLoaded] = useState<boolean>(false);
  const [visitsLimit, setVisitsLimit] = useState<number>(200);

  const isBootstrappingRef = useRef(false);
  const refreshInFlightRef = useRef<Promise<FirestoreConnectionStatus | null> | null>(null);
  const inflightCategoryRef = useRef<Map<string, Promise<void>>>(new Map());
  const inflightMutationRef = useRef<Map<string, Promise<any>>>(new Map());
  const localPasswordHintsRef = useRef<Record<string, string>>((() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem('sda_pw_hints_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  })());

  const saveLocalPasswordHint = useCallback((username: string, pw: string) => {
    const cleanUser = sanitizeUsername(username);
    const cleanPw = pw.trim();
    if (!cleanUser || !cleanPw) return;
    localPasswordHintsRef.current = {
      ...localPasswordHintsRef.current,
      [cleanUser]: cleanPw,
    };
    try {
      localStorage.setItem('sda_pw_hints_v1', JSON.stringify(localPasswordHintsRef.current));
    } catch {
      // ignore storage errors
    }
    setCloudUsers((prev) =>
      prev.map((u) => (u.username.toLowerCase() === cleanUser ? { ...u, password: cleanPw } : u))
    );
  }, []);

  const [cloudUsers, setCloudUsers] = useState<User[]>([]);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [cloudProductOverrides, setCloudProductOverrides] = useState<Map<string, Product & { active: boolean }>>(
    () => new Map()
  );
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [fieldReports, setFieldReports] = useState<FieldVisitReport[]>([]);
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('sda_theme') === 'dark' ? 'dark' : 'light';
      } catch {
        return 'light';
      }
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('sda_theme', theme);
    } catch {
      // ignore storage errors
    }
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme === 'dark' ? '#0f172a' : '#4f46e5');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const refreshAuthStatus = useCallback(async (): Promise<FirestoreConnectionStatus | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const run = (async (): Promise<FirestoreConnectionStatus | null> => {
      try {
        const timedOutToken: FirestoreConnectionStatus = {
          ok: false,
          missingDatabase: typeof navigator === 'undefined' ? true : navigator.onLine,
        };
        const conn = await Promise.race([
          testConnection(),
          new Promise<FirestoreConnectionStatus>((resolve) =>
            setTimeout(() => resolve(timedOutToken), 3500)
          ),
        ]);

        if (conn.ok) {
          setIsFirestoreMissing(false);
          setIsFirestoreRulesMissing(false);
          setIsAuthInitialized(Boolean(conn.authInitialized));
          return conn;
        }

        if (conn.permissionDenied) {
          setIsFirestoreMissing(false);
          setIsFirestoreRulesMissing(true);
          return conn;
        }

        if (conn.missingDatabase || (conn.offline && (typeof navigator === 'undefined' || navigator.onLine))) {
          setIsFirestoreMissing(true);
          setIsFirestoreRulesMissing(false);
        }
        return conn;
      } catch {
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  }, []);

  const seedInitialDataOnce = useCallback(
    async (adminUid: string, uidByStaffId: Map<string, string>) => {
      const metaRef = doc(db, 'appMeta', 'seed');
      try {
        const metaSnap = await getDoc(metaRef);
        if (metaSnap.exists()) return;

        const batch = writeBatch(db);
        batch.set(metaRef, {
          seeded: true,
          seededBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const v of INITIAL_VISITS.slice(0, 7)) {
          const mappedManagerId = uidByStaffId.get(v.managerId) || v.managerId;
          const vRef = doc(db, 'visits', v.id);
          batch.set(
            vRef,
            buildVisitWritePayload(
              v.id,
              { ...v, managerId: mappedManagerId, authorUid: adminUid },
              true
            )
          );
        }

        for (const r of INITIAL_FIELD_REPORTS.slice(0, 2)) {
          const mappedAuthorId = uidByStaffId.get(r.authorId) || r.authorId;
          const rRef = doc(db, 'fieldReports', r.id);
          batch.set(
            rRef,
            buildFieldReportWritePayload(
              r.id,
              { ...r, authorId: mappedAuthorId },
              adminUid,
              true
            )
          );
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'appMeta/seed');
      }
    },
    []
  );

  const resolveSignedInUser = useCallback(async (fbUser: FirebaseAuthUser) => {
    const userRef = doc(db, 'users', fbUser.uid);
    let userSnap;
    try {
      userSnap = await withTimeout(getDoc(userRef), 10000);
    } catch (error: any) {
      const code = String(error?.code || '');
      const msg = String(error?.message || '');
      if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
        setIsFirestoreRulesMissing(true);
        setCurrentUser(null);
        setAuthNotice(
          'تم رفض الوصول إلى قاعدة البيانات: يرجى نشر قواعد الحماية (Firestore Rules) في لوحة Firebase ثم المحاولة مجدداً.'
        );
        await signOut(auth).catch(() => {});
        return;
      }
      if (code === 'unavailable' || msg.includes('offline') || msg.includes('not found')) {
        setIsFirestoreMissing(true);
        setCurrentUser(null);
        setAuthNotice('تعذر الاتصال بقاعدة بيانات Firestore. يرجى التأكد من إعداد القاعدة والمحاولة مجدداً.');
        await signOut(auth).catch(() => {});
        return;
      }
      handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
    }

    const data = userSnap.data();
    if (!userSnap.exists() || !data || data.active !== true) {
      setCurrentUser(null);
      setAuthNotice('هذا الحساب غير مفعل أو تم تعديل بيانات دخوله من قبل مدير التطبيق. يرجى تسجيل الدخول بالبيانات الجديدة.');
      await signOut(auth).catch(() => {});
      return;
    }

    setCurrentUser({
      id: fbUser.uid,
      staffId: String(data.staffId || fbUser.uid),
      name: String(data.name || 'مستخدم SDA'),
      username: String(data.username || 'user'),
      email: String(data.email || fbUser.email || ''),
      role: data.role as UserRole,
      province: (data.province || 'all') as Province | 'all',
      phone: String(data.phone || ''),
      teamOrRoute: String(data.teamOrRoute || ''),
      active: Boolean(data.active),
      authVersion: Number(data.authVersion) || 1,
    });
  }, []);

  // Firebase Auth Readiness Gate & Bootstrap Flag Check
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);

      if (isBootstrappingRef.current) {
        return;
      }

      if (!fbUser) {
        const isAutostart =
          typeof window !== 'undefined' &&
          (new URLSearchParams(window.location.search).get('autostart') === '1' ||
            new URLSearchParams(window.location.search).get('demo') === '1');

        if (isAutostart && active) {
          setCurrentUser(INITIAL_USERS[0]);
          setCloudUsers(INITIAL_USERS);
          setVisits(INITIAL_VISITS);
          setFieldReports(INITIAL_FIELD_REPORTS);
          setAuthReady(true);
          setIsLoadingAuth(false);
          return;
        }

        setCurrentUser(null);
        setIsCatalogRulesPending(false);
        setCloudUsers([]);
        setCustomCategories([]);
        setCloudProductOverrides(new Map());
        setVisits([]);
        setFieldReports([]);
        if (active) {
          setAuthReady(true);
          setIsLoadingAuth(false);
        }
        void refreshAuthStatus();
        return;
      }

      setIsLoadingAuth(true);
      try {
        const [status] = await Promise.all([
          refreshAuthStatus(),
          resolveSignedInUser(fbUser),
        ]);
        if (status?.permissionDenied || status?.missingDatabase) {
          setCurrentUser(null);
          await signOut(auth).catch(() => {});
          return;
        }
      } catch {
        setCurrentUser(null);
        setAuthNotice('تعذر التحقق من حسابك. يرجى تسجيل الدخول مرة أخرى.');
      } finally {
        if (active) {
          setAuthReady(true);
          setIsLoadingAuth(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshAuthStatus, resolveSignedInUser]);

  // Firestore Real-Time Subscriptions (strictly gated on authReady && currentUser)
  const currentUid = currentUser?.id || '';
  const currentRole = currentUser?.role || '';
  const currentProvince = currentUser?.province || '';

  useEffect(() => {
    if (!authReady || !currentUid || !currentRole || !firebaseUser) return;

    const unsubs: Array<() => void> = [];

    // 1. Categories
    const catsQuery = query(collection(db, 'categories'), where('active', '==', true), limit(100));
    unsubs.push(
      onSnapshot(
        catsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => String(d.data()?.name || '').trim())
            .filter(Boolean);
          setCustomCategories(list);
          setIsCatalogRulesPending(false);
        },
        (error) => {
          if (isPermissionDeniedError(error)) {
            console.warn('Catalog categories cloud sync pending Firestore rules update; using default categories.');
            setIsCatalogRulesPending(true);
            return;
          }
          handleFirestoreError(error, OperationType.LIST, 'categories');
        }
      )
    );

    // 2. Product overrides & custom items
    const productsQuery = query(collection(db, 'products'), limit(200));
    unsubs.push(
      onSnapshot(
        productsQuery,
        (snap) => {
          const map = new Map<string, Product & { active: boolean }>();
          for (const d of snap.docs) {
            const raw = d.data();
            map.set(d.id, {
              id: d.id,
              name: String(raw.name || ''),
              category: String(raw.category || DEFAULT_CATEGORIES[0]),
              unitWeightKg: Number(raw.unitWeightKg) || 0,
              unitWeightInput: Number(raw.unitWeightInput) || 0,
              weightUnit: raw.weightUnit === 'kg' ? 'kg' : 'g',
              code: String(raw.code || ''),
              unitsPerCarton: Number(raw.unitsPerCarton) || 24,
              isCustom: Boolean(raw.isCustom),
              active: raw.active !== false,
              createdAt: timestampToIso(raw.createdAt),
            });
          }
          setCloudProductOverrides(map);
          setIsCatalogRulesPending(false);
        },
        (error) => {
          if (isPermissionDeniedError(error)) {
            console.warn('Catalog products cloud sync pending Firestore rules update; using bundled catalog.');
            setIsCatalogRulesPending(true);
            return;
          }
          handleFirestoreError(error, OperationType.LIST, 'products');
        }
      )
    );

    // 3. Visits (strictly scoped for branch sales_manager to pass security rules; progressive limit pagination)
    setIsInitialDataLoaded(false);
    const visitsQuery =
      currentRole === 'sales_manager' && currentProvince !== 'all'
        ? query(collection(db, 'visits'), where('province', '==', currentProvince), limit(visitsLimit))
        : query(collection(db, 'visits'), limit(visitsLimit));
    unsubs.push(
      onSnapshot(
        visitsQuery,
        (snap) => {
          const list: VisitRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              customerName: String(raw.customerName || ''),
              ownerName: String(raw.ownerName || ''),
              phone: String(raw.phone || ''),
              storeType: normalizeStoreType(raw.storeType),
              customerGrade: ['ممتاز', 'جيد', 'جديد'].includes(raw.customerGrade) ? raw.customerGrade : 'جيد',
              province: normalizeProvince(raw.province),
              managerId: String(raw.managerId || ''),
              managerName: String(raw.managerName || ''),
              date: normalizeDateYYYYMMDD(raw.date),
              timestamp: String(raw.timestamp || ''),
              items: Array.isArray(raw.items) ? raw.items : [],
              unavailableItems: Array.isArray(raw.unavailableItems) ? raw.unavailableItems : [],
              visitPhotos: Array.isArray(raw.visitPhotos) ? raw.visitPhotos : [],
              availablePhotos: Array.isArray(raw.availablePhotos) ? raw.availablePhotos : [],
              unavailablePhotos: Array.isArray(raw.unavailablePhotos) ? raw.unavailablePhotos : [],
              totalWeightKg: Number(raw.totalWeightKg) || 0,
              totalItemsCount: Number(raw.totalItemsCount) || 0,
              notes: String(raw.notes || ''),
              createdAt: timestampToIso(raw.createdAt),
            };
          });
          setVisits(list);
          setIsInitialDataLoaded(true);
        },
        (error) => {
          setIsInitialDataLoaded(true);
          handleFirestoreError(error, OperationType.LIST, 'visits');
        }
      )
    );

    // 4. Field Reports (strictly scoped for branch sales_manager)
    const reportsQuery =
      currentRole === 'sales_manager' && currentProvince !== 'all'
        ? query(collection(db, 'fieldReports'), where('province', '==', currentProvince), limit(100))
        : query(collection(db, 'fieldReports'), limit(100));
    unsubs.push(
      onSnapshot(
        reportsQuery,
        (snap) => {
          const list: FieldVisitReport[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              title: String(raw.title || ''),
              province: normalizeProvince(raw.province),
              routeName: String(raw.routeName || ''),
              date: normalizeDateYYYYMMDD(raw.date),
              authorId: String(raw.authorId || raw.authorUid || ''),
              authorName: String(raw.authorName || ''),
              reportedStoreCount: Number(raw.reportedStoreCount) || 0,
              useAutoStoreCount: Boolean(raw.useAutoStoreCount),
              activities: Array.isArray(raw.activities) ? raw.activities : [],
              threats: Array.isArray(raw.threats) ? raw.threats : [],
              recommendations: Array.isArray(raw.recommendations) ? raw.recommendations : [],
              stores: Array.isArray(raw.stores) ? raw.stores : [],
              matrixRows: Array.isArray(raw.matrixRows) ? raw.matrixRows : [],
              matrixCells: raw.matrixCells && typeof raw.matrixCells === 'object' ? raw.matrixCells : {},
              photos: Array.isArray(raw.photos) ? raw.photos : [],
              createdAt: timestampToIso(raw.createdAt),
              updatedAt: timestampToIso(raw.updatedAt),
            };
          });
          setFieldReports(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'fieldReports')
      )
    );

    // 5. Users (Admin & SDA Manager see team list; branch sales_manager sees own profile)
    if (currentRole === 'super_admin' || currentRole === 'sda_manager') {
      const usersQuery = query(collection(db, 'users'), limit(100));
      unsubs.push(
        onSnapshot(
          usersQuery,
          (snap) => {
            const list: User[] = snap.docs.map((d) => {
              const raw = d.data();
              const uname = String(raw.username || '');
              return {
                id: d.id,
                staffId: String(raw.staffId || d.id),
                name: String(raw.name || ''),
                username: uname,
                email: String(raw.email || ''),
                role: raw.role as UserRole,
                province: raw.province as Province | 'all',
                phone: String(raw.phone || ''),
                teamOrRoute: String(raw.teamOrRoute || ''),
                active: Boolean(raw.active),
                authVersion: Number(raw.authVersion) || 1,
                password: resolveDisplayedPassword(raw.password, uname, localPasswordHintsRef.current),
              };
            });
            setCloudUsers(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'users')
        )
      );
    } else {
      const selfRef = doc(db, 'users', currentUid);
      let hadSelfDoc = false;
      unsubs.push(
        onSnapshot(
          selfRef,
          (snap) => {
            if (!snap.exists()) {
              if (hadSelfDoc) {
                setAuthNotice(
                  'تم تحديث بيانات الدخول أو كلمة المرور لحسابك من قبل مدير التطبيق. يرجى تسجيل الدخول بالرمز السري الجديد.'
                );
                void signOut(auth).catch(() => {});
              }
              return;
            }
            hadSelfDoc = true;
            const raw = snap.data();
            const uname = String(raw.username || '');
            const selfUser: User = {
              id: snap.id,
              staffId: String(raw.staffId || snap.id),
              name: String(raw.name || ''),
              username: uname,
              email: String(raw.email || ''),
              role: raw.role as UserRole,
              province: raw.province as Province | 'all',
              phone: String(raw.phone || ''),
              teamOrRoute: String(raw.teamOrRoute || ''),
              active: Boolean(raw.active),
              authVersion: Number(raw.authVersion) || 1,
              password: resolveDisplayedPassword(raw.password, uname, localPasswordHintsRef.current),
            };
            setCloudUsers([selfUser]);
            setCurrentUser(selfUser);
          },
          (error) => handleFirestoreError(error, OperationType.GET, `users/${currentUid}`)
        )
      );
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, currentUid, currentRole, currentProvince, visitsLimit]);

  // Sync filters when user changes
  useEffect(() => {
    if (!currentUser) {
      setFilters(defaultFilters);
      return;
    }
    if (currentUser.role === 'sales_manager' && currentUser.province !== 'all') {
      setFilters((prev) => ({
        ...prev,
        province: currentUser.province as Province,
        managerId: '',
      }));
    } else {
      setFilters((prev) => ({
        ...prev,
        province: 'all',
        managerId: '',
      }));
    }
  }, [currentUser]);

  // Merged Categories & Products (bundled catalog + Firestore overrides/additions)
  const categories = useMemo(() => {
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...customCategories].map((c) => c.trim()).filter(Boolean)));
  }, [customCategories]);

  const products = useMemo(() => {
    const result: Product[] = [];
    const handledIds = new Set<string>();

    for (const p of INITIAL_PRODUCTS) {
      handledIds.add(p.id);
      const override = cloudProductOverrides.get(p.id);
      if (override) {
        if (override.active) {
          result.push(override);
        }
      } else {
        result.push(p);
      }
    }

    const customAdditions: Product[] = [];
    cloudProductOverrides.forEach((p, id) => {
      if (!handledIds.has(id) && p.active) {
        customAdditions.push(p);
      }
    });

    return [...customAdditions, ...result];
  }, [cloudProductOverrides]);

  const mergedVisits = useMemo(() => {
    const list: VisitRecord[] = [];
    const seen = new Set<string>();

    for (const report of fieldReports) {
      for (const store of report.stores) {
        const id = `fvr-visit-${report.id}-${store.id}`;
        seen.add(id);
        const items = store.availableItems || [];
        const unavailableItems = store.unavailableItems || [];
        const totalItemsCount = items.reduce((sum, i) => sum + i.qty, 0);
        const totalWeightKg =
          Math.round(items.reduce((sum, i) => sum + i.totalWeightKg, 0) * 1000) / 1000;

        list.push({
          id,
          customerName: store.storeName,
          ownerName: store.ownerName || '',
          phone: store.phone || '',
          storeType: store.storeType || 'مفرد',
          province: report.province,
          managerId: report.authorId,
          managerName: report.authorName,
          date: store.visitDate || report.date,
          timestamp: report.createdAt || new Date().toISOString(),
          items,
          unavailableItems,
          visitPhotos: (store.photos || []).map((p) => ({
            id: p.id,
            dataUrl: p.dataUrl,
            caption: p.caption || 'صورة زيارة المحل',
          })),
          availablePhotos: [],
          unavailablePhotos: [],
          totalWeightKg,
          totalItemsCount,
          notes: store.note || '',
          createdAt: report.createdAt || new Date().toISOString(),
        });
      }
    }

    for (const v of visits) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        list.push(v);
      }
    }

    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [fieldReports, visits]);

  const scopedVisits = useMemo(
    () => (currentUser ? scopeVisitsByUser(mergedVisits, currentUser) : []),
    [mergedVisits, currentUser]
  );
  const scopedUsers = useMemo(
    () => (currentUser ? scopeUsersByUser(cloudUsers, currentUser) : []),
    [cloudUsers, currentUser]
  );
  const scopedFieldReports = useMemo(
    () => (currentUser ? scopeFieldReportsByUser(fieldReports, currentUser) : []),
    [fieldReports, currentUser]
  );

  const hasMoreVisits = visits.length >= visitsLimit && visitsLimit < 1000;
  const loadMoreVisits = useCallback(() => {
    setVisitsLimit((prev) => Math.min(1000, prev + 200));
  }, []);

  // Create credentials via isolated secondary Auth without disrupting current admin session
  const createSecondaryAccount = useCallback(
    async (
      username: string,
      password: string,
      startingVersion = 1
    ): Promise<{ uid: string; authEmail: string; version: number }> => {
      await setPersistence(secondaryAuth, inMemoryPersistence).catch(() => {});
      let version = Math.max(1, startingVersion);
      for (let attempt = 0; attempt < 15; attempt++) {
        const authEmail = toAuthEmail(username, version);
        try {
          const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
          const uid = cred.user.uid;
          await signOut(secondaryAuth).catch(() => {});
          return { uid, authEmail, version };
        } catch (err: any) {
          if (err?.code === 'auth/email-already-in-use') {
            version += 1;
            continue;
          }
          throw err;
        }
      }
      throw new Error('تعذر إنشاء معرف دخول فريد للمستخدم');
    },
    []
  );

  // First-Run Bootstrap: Admin assigns initial passwords for all 5 SDA accounts
  const bootstrapAuth = useCallback(async (passwords: Record<string, string>): Promise<ActionResult> => {
    setAuthNotice(null);

    for (const u of INITIAL_USERS) {
      const pw = (passwords[u.id] || '').trim();
      if (pw.length < 6) {
        return {
          ok: false,
          error: `كلمة المرور الخاصة بـ "${u.name}" يجب أن تكون 6 أحرف أو أرقام على الأقل`,
        };
      }
    }

    const adminSeed = INITIAL_USERS.find((u) => u.role === 'super_admin')!;
    const adminPassword = passwords[adminSeed.id].trim();

    try {
      const conn = await Promise.race([
        testConnection(),
        new Promise<FirestoreConnectionStatus>((resolve) =>
          setTimeout(() => resolve({ ok: false, missingDatabase: true }), 4000)
        ),
      ]);
      if (conn.ok && conn.authInitialized) {
        setIsFirestoreMissing(false);
        setIsFirestoreRulesMissing(false);
        setIsAuthInitialized(true);
        return {
          ok: false,
          error: 'تم تفعيل كلمات المرور الأولية مسبقاً. يرجى تسجيل الدخول باسم المستخدم وكلمة المرور.',
        };
      }
      if (conn.permissionDenied) {
        setIsFirestoreRulesMissing(true);
        return {
          ok: false,
          error:
            'تم رفض الوصول إلى قاعدة البيانات: يرجى نشر قواعد الحماية (Firestore Rules) في لوحة مشروع salesda-6a546 أولاً ثم المحاولة مجدداً.',
        };
      }
      if (conn.missingDatabase || conn.offline) {
        setIsFirestoreMissing(true);
        return {
          ok: false,
          error: `قاعدة بيانات Firestore (${FIREBASE_DATABASE_ID}) غير متاحة بعد في مشروع salesda-6a546. يرجى التأكد من وجودها ونشر قواعد الحماية أولاً.`,
        };
      }
    } catch {
      // Proceed to bootstrap check
    }

    isBootstrappingRef.current = true;
    try {
      let adminVersion = 1;
      let adminAuthEmail = toAuthEmail(adminSeed.username, adminVersion);
      let adminCredUser: FirebaseAuthUser | null = null;

      for (let attempt = 1; attempt <= 10; attempt++) {
        adminVersion = attempt;
        adminAuthEmail = toAuthEmail(adminSeed.username, adminVersion);
        try {
          const cred = await createUserWithEmailAndPassword(auth, adminAuthEmail, adminPassword);
          adminCredUser = cred.user;
          break;
        } catch (err: any) {
          if (err?.code === 'auth/operation-not-allowed') {
            return {
              ok: false,
              code: 'auth/operation-not-allowed',
              error: 'ميزة تسجيل الدخول باسم المستخدم وكلمة المرور (Email/Password) غير مفعلة بعد في إعدادات Firebase.',
            };
          }
          if (err?.code === 'auth/email-already-in-use') {
            try {
              const cred = await signInWithEmailAndPassword(auth, adminAuthEmail, adminPassword);
              adminCredUser = cred.user;
              break;
            } catch {
              continue;
            }
          }
          throw err;
        }
      }

      if (!adminCredUser) {
        throw new Error('تعذر إنشاء أو تفعيل حساب مدير التطبيق');
      }

      const adminUid = adminCredUser.uid;
      const uidByStaffId = new Map<string, string>();
      uidByStaffId.set(adminSeed.id, adminUid);

      // Provision the 4 manager Auth accounts in parallel so Firebase Auth setup completes quickly.
      const others = INITIAL_USERS.filter((u) => u.id !== adminSeed.id);
      const provisionedManagers = await Promise.all(
        others.map(async (u) => {
          const pw = passwords[u.id].trim();
          const created = await withTimeout(
            createSecondaryAccount(u.username, pw, 1),
            12000,
            'انتهت مهلة إنشاء حسابات المدراء، يرجى المحاولة مجدداً'
          );
          uidByStaffId.set(u.id, created.uid);
          return {
            user: u,
            uid: created.uid,
            authEmail: created.authEmail,
            version: created.version,
          };
        })
      );

      // Write admin + authMeta + all 5 users + all 5 authLookup records in one atomic batch
      const setupBatch = writeBatch(db);
      setupBatch.set(doc(db, 'appMeta', 'auth'), {
        initialized: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setupBatch.set(doc(db, 'admins', adminUid), {
        uid: adminUid,
        email: adminAuthEmail,
        createdAt: serverTimestamp(),
      });
      setupBatch.set(doc(db, 'users', adminUid), {
        uid: adminUid,
        staffId: adminSeed.id,
        name: adminSeed.name,
        username: adminSeed.username,
        email: adminAuthEmail,
        role: adminSeed.role,
        province: adminSeed.province,
        phone: adminSeed.phone,
        teamOrRoute: adminSeed.teamOrRoute || '',
        authVersion: adminVersion,
        active: true,
        password: adminPassword,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setupBatch.set(doc(db, 'authLookup', adminSeed.username), {
        username: adminSeed.username,
        authEmail: adminAuthEmail,
        version: adminVersion,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const mgr of provisionedManagers) {
        const u = mgr.user;
        const pw = passwords[u.id].trim();
        setupBatch.set(doc(db, 'users', mgr.uid), {
          uid: mgr.uid,
          staffId: u.id,
          name: u.name,
          username: u.username,
          email: mgr.authEmail,
          role: u.role,
          province: u.province,
          phone: u.phone,
          teamOrRoute: u.teamOrRoute || '',
          authVersion: mgr.version,
          active: true,
          password: pw,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setupBatch.set(doc(db, 'authLookup', u.username), {
          username: u.username,
          authEmail: mgr.authEmail,
          version: mgr.version,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await Promise.race([
        setupBatch.commit(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_TIMEOUT')), 10000)
        ),
      ]);

      saveLocalPasswordHint(adminSeed.username, adminPassword);
      for (const mgr of provisionedManagers) {
        saveLocalPasswordHint(mgr.user.username, passwords[mgr.user.id].trim());
      }
      await seedInitialDataOnce(adminUid, uidByStaffId);
      setIsFirestoreMissing(false);
      setIsFirestoreRulesMissing(false);
      setIsAuthInitialized(true);
      setFirebaseUser(adminCredUser);
      await resolveSignedInUser(adminCredUser);
      await refreshAuthStatus();
      setAuthReady(true);
      setIsLoadingAuth(false);
      return { ok: true };
    } catch (err: any) {
      await signOut(auth).catch(() => {});
      if (err?.code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          code: 'auth/operation-not-allowed',
          error: 'ميزة تسجيل الدخول باسم المستخدم وكلمة المرور (Email/Password) غير مفعلة بعد في إعدادات Firebase.',
        };
      }
      if (err?.code === 'auth/weak-password') {
        return { ok: false, error: 'كلمة المرور ضعيفة جداً. يجب أن لا تقل عن 6 أحرف.' };
      }
      if (
        err?.code === 'permission-denied' ||
        String(err?.message || '').includes('Missing or insufficient permissions')
      ) {
        setIsFirestoreRulesMissing(true);
        return {
          ok: false,
          error:
            'تم رفض الكتابة في قاعدة بيانات Firestore: يرجى نشر قواعد الحماية (Firestore Rules) في لوحة مشروع salesda-6a546 أولاً ثم المحاولة مجدداً.',
        };
      }
      if (
        err?.message === 'FIRESTORE_TIMEOUT' ||
        err?.code === 'not-found' ||
        err?.code === 'unavailable' ||
        String(err?.message || '').includes('not found')
      ) {
        setIsFirestoreMissing(true);
        return {
          ok: false,
          error: `تعذر الوصول إلى قاعدة بيانات Firestore (${FIREBASE_DATABASE_ID}) في مشروع salesda-6a546. تأكد من وجود القاعدة ونشر قواعد الحماية في لوحة Firebase.`,
        };
      }
      return { ok: false, error: 'تعذر حفظ كلمات المرور الأولية في السحابة، يرجى المحاولة مرة أخرى.' };
    } finally {
      isBootstrappingRef.current = false;
    }
  }, [createSecondaryAccount, refreshAuthStatus, resolveSignedInUser, seedInitialDataOnce, testConnection]);

  // Username Handle or Email + Password Login
  const login = useCallback(async (usernameOrEmail: string, password: string): Promise<ActionResult> => {
    setAuthNotice(null);
    const trimmed = (usernameOrEmail || '').trim();
    if (!trimmed || !password) {
      return { ok: false, error: 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور' };
    }

    const resolved = resolveLoginIdentifier(trimmed);
    if (resolved.kind === 'invalid') {
      return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
    }

    const resolveLookupAuthEmail = async (handle: string): Promise<{ authEmail: string | null; inactive?: boolean }> => {
      const lookupRef = doc(db, 'authLookup', handle);
      let lookupSnap;
      try {
        lookupSnap = await withTimeout(getDocFromServer(lookupRef), 8000);
      } catch (serverErr: any) {
        const code = String(serverErr?.code || '');
        if (code === 'permission-denied') throw serverErr;
        lookupSnap = await withTimeout(getDoc(lookupRef), 8000);
      }
      if (!lookupSnap.exists()) {
        return { authEmail: null };
      }
      if (lookupSnap.data()?.active !== true) {
        return { authEmail: null, inactive: true };
      }
      return { authEmail: String(lookupSnap.data()?.authEmail || '') || null };
    };

    try {
      if (resolved.kind === 'handle') {
        const lookedUp = await resolveLookupAuthEmail(resolved.handle);
        if (lookedUp.inactive || !lookedUp.authEmail) {
          return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
        }
        await signInWithEmailAndPassword(auth, lookedUp.authEmail, password);
        saveLocalPasswordHint(resolved.handle, password);
        await refreshAuthStatus();
        return { ok: true };
      }

      if (resolved.kind === 'handle_email') {
        if (resolved.isVersionedAuthEmail) {
          try {
            await signInWithEmailAndPassword(auth, resolved.email, password);
            saveLocalPasswordHint(resolved.handle, password);
            await refreshAuthStatus();
            return { ok: true };
          } catch (directErr: any) {
            const directCode = directErr?.code || '';
            if (directCode !== 'auth/user-not-found' && directCode !== 'auth/invalid-credential') {
              throw directErr;
            }
          }
        }

        const lookedUp = await resolveLookupAuthEmail(resolved.handle);
        if (lookedUp.inactive) {
          return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
        }
        const targetEmail = lookedUp.authEmail || resolved.email;
        await signInWithEmailAndPassword(auth, targetEmail, password);
        saveLocalPasswordHint(resolved.handle, password);
        await refreshAuthStatus();
        return { ok: true };
      }

      // Standard email login (e.g., admin Gmail or external Firebase Auth email)
      try {
        await signInWithEmailAndPassword(auth, resolved.email, password);
        if (resolved.fallbackHandle) {
          saveLocalPasswordHint(resolved.fallbackHandle, password);
        }
        await refreshAuthStatus();
        return { ok: true };
      } catch (emailErr: any) {
        const emailCode = emailErr?.code || '';
        if (
          resolved.fallbackHandle &&
          (emailCode === 'auth/user-not-found' || emailCode === 'auth/invalid-credential')
        ) {
          const lookedUp = await resolveLookupAuthEmail(resolved.fallbackHandle);
          if (lookedUp.authEmail && !lookedUp.inactive) {
            await signInWithEmailAndPassword(auth, lookedUp.authEmail, password);
            saveLocalPasswordHint(resolved.fallbackHandle, password);
            await refreshAuthStatus();
            return { ok: true };
          }
        }
        throw emailErr;
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          code: 'auth/operation-not-allowed',
          error: 'ميزة تسجيل الدخول باسم المستخدم وكلمة المرور (Email/Password) غير مفعلة بعد في إعدادات Firebase.',
        };
      }
      if (
        code === 'permission-denied' ||
        String(err?.message || '').includes('Missing or insufficient permissions')
      ) {
        setIsFirestoreRulesMissing(true);
        return {
          ok: false,
          error:
            'تم رفض الوصول إلى قاعدة البيانات: تأكد من نشر قواعد الحماية (Firestore Rules) في لوحة مشروع salesda-6a546.',
        };
      }
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/user-not-found'
      ) {
        return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
      }
      if (code === 'auth/too-many-requests') {
        return { ok: false, error: 'تم حظر المحاولات مؤقتاً لكثرة المحاولات الخاطئة. يرجى المحاولة بعد قليل.' };
      }
      if (err instanceof RequestTimeoutError) {
        return { ok: false, error: err.message };
      }
      return { ok: false, error: 'تعذر تسجيل الدخول، يرجى التأكد من الاتصال والمحاولة مرة أخرى.' };
    }
  }, [refreshAuthStatus]);

  const logout = useCallback(async () => {
    setAuthNotice(null);
    await signOut(auth);
  }, []);

  const addUser = useCallback(async (userData: CreateUserInput): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'super_admin') {
      return { ok: false, error: 'هذه الصلاحية مخصصة لمدير التطبيق فقط' };
    }

    const cleanUsername = sanitizeUsername(userData.username);
    if (!isValidUsernameFormat(cleanUsername)) {
      return {
        ok: false,
        error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل وبالأحرف الإنجليزية والأرقام فقط (مثال: ali.tikrit)',
      };
    }

    const rawPassword = (userData.password || '').trim();
    if (rawPassword.length < 6) {
      return { ok: false, error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل' };
    }

    if (cloudUsers.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { ok: false, error: 'اسم المستخدم مسجل مسبقاً لحساب آخر' };
    }

    let startingVersion = 1;
    let lookupExists = false;
    try {
      const lookupSnap = await getDoc(doc(db, 'authLookup', cleanUsername));
      if (lookupSnap.exists()) {
        lookupExists = true;
        if (lookupSnap.data()?.active === true) {
          return { ok: false, error: 'اسم المستخدم مسجل مسبقاً لحساب آخر' };
        }
        startingVersion = (Number(lookupSnap.data()?.version) || 1) + 1;
      }
    } catch {
      // ignore if lookup doesn't exist
    }

    const resolvedProvince =
      userData.role === 'super_admin' || userData.role === 'sda_manager'
        ? 'all'
        : normalizeProvince(userData.province);

    try {
      const created = await createSecondaryAccount(cleanUsername, rawPassword, startingVersion);
      const staffId = `staff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const commitAddBatch = async (includePasswordField: boolean) => {
        const batch = writeBatch(db);
        const safeName = String(userData.name || '').trim().slice(0, 120) || cleanUsername;
        const userDocPayload = buildFirestoreUserPayload(
          {
            uid: created.uid,
            staffId,
            name: safeName,
            username: cleanUsername,
            email: created.authEmail,
            role: userData.role,
            province: resolvedProvince,
            phone: String(userData.phone || '').trim().slice(0, 40),
            teamOrRoute: String(userData.teamOrRoute || '').trim().slice(0, 160),
            authVersion: created.version,
            active: userData.active !== false,
            password: rawPassword.slice(0, 100),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          includePasswordField
        );
        batch.set(doc(db, 'users', created.uid), userDocPayload);
        if (lookupExists) {
          batch.update(doc(db, 'authLookup', cleanUsername), {
            authEmail: created.authEmail,
            version: created.version,
            active: userData.active !== false,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'authLookup', cleanUsername), {
            username: cleanUsername,
            authEmail: created.authEmail,
            version: created.version,
            active: userData.active !== false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (userData.role === 'super_admin') {
          batch.set(doc(db, 'admins', created.uid), {
            uid: created.uid,
            email: created.authEmail,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
      };

      try {
        await commitAddBatch(true);
        setIsUserRulesPending(false);
      } catch (commitErr) {
        if (!isPermissionDeniedError(commitErr)) throw commitErr;
        await commitAddBatch(false);
        setIsUserRulesPending(true);
      }
      saveLocalPasswordHint(cleanUsername, rawPassword);
      return { ok: true };
    } catch (err: any) {
      if (isPermissionDeniedError(err)) {
        setIsUserRulesPending(true);
        return {
          ok: false,
          code: 'permission-denied',
          error: formatUserMutationError(err),
        };
      }
      return { ok: false, error: formatUserMutationError(err) };
    }
  }, [cloudUsers, createSecondaryAccount, currentUser]);

  const updateUser = useCallback(async (updated: UpdateUserInput): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'super_admin') {
      return { ok: false, error: 'هذه الصلاحية مخصصة لمدير التطبيق فقط' };
    }

    const existingTarget = cloudUsers.find((u) => u.id === updated.id);
    if (!existingTarget) {
      return { ok: false, error: 'الحساب المطلوب تعديله غير موجود' };
    }

    const isSelf = updated.id === currentUser.id;
    const oldUsername = existingTarget.username.trim().toLowerCase();
    const newUsername = isSelf ? oldUsername : sanitizeUsername(updated.username);
    const newPassword = (updated.password || '').trim();

    if (!isValidUsernameFormat(newUsername)) {
      return {
        ok: false,
        error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل وبالأحرف الإنجليزية والأرقام فقط',
      };
    }

    if (
      !isSelf &&
      newUsername !== oldUsername &&
      cloudUsers.some((u) => u.id !== updated.id && u.username.toLowerCase() === newUsername)
    ) {
      return { ok: false, error: 'اسم المستخدم الجديد مستخدم بالفعل لحساب آخر' };
    }

    if (newPassword && newPassword.length < 6) {
      return { ok: false, error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل' };
    }

    if (!isSelf && newUsername !== oldUsername && !newPassword) {
      return { ok: false, error: 'عند تغيير اسم المستخدم يرجى إدخال كلمة المرور الجديدة للحساب' };
    }

    const resolvedProvince =
      updated.role === 'super_admin' || updated.role === 'sda_manager'
        ? 'all'
        : normalizeProvince(updated.province);

    const cleanName = String(updated.name || '').trim().slice(0, 120) || existingTarget.name || newUsername;
    const cleanPhone = String(updated.phone || '').trim().slice(0, 40);
    const cleanTeam = String(updated.teamOrRoute || '').trim().slice(0, 160);
    const boundedPassword = newPassword.slice(0, 100);

    // Local preview / autostart fallback when no live Firebase session is active
    if (!firebaseUser) {
      const nextUser: User = {
        ...existingTarget,
        name: cleanName,
        username: newUsername,
        role: updated.role,
        province: resolvedProvince,
        phone: cleanPhone,
        teamOrRoute: cleanTeam,
        active: updated.active !== false,
        authVersion: boundedPassword ? (existingTarget.authVersion || 1) + 1 : existingTarget.authVersion || 1,
        password: boundedPassword || existingTarget.password,
      };
      setCloudUsers((prev) => prev.map((u) => (u.id === updated.id ? nextUser : u)));
      if (isSelf) {
        setCurrentUser(nextUser);
      }
      if (boundedPassword) {
        saveLocalPasswordHint(newUsername, boundedPassword);
      }
      return { ok: true };
    }

    try {
      // Self update: keep same UID, update password in place via updatePassword if supplied
      if (isSelf) {
        if (boundedPassword && auth.currentUser) {
          try {
            await updatePassword(auth.currentUser, boundedPassword);
          } catch (pwErr: any) {
            if (pwErr?.code === 'auth/requires-recent-login') {
              const currentEmail = auth.currentUser.email || existingTarget.email;
              const currentSecret =
                localPasswordHintsRef.current[oldUsername] ||
                (existingTarget.password && existingTarget.password !== '123456'
                  ? existingTarget.password
                  : '');
              if (currentEmail && currentSecret) {
                try {
                  await reauthenticateWithCredential(
                    auth.currentUser,
                    EmailAuthProvider.credential(currentEmail, currentSecret)
                  );
                  await updatePassword(auth.currentUser, boundedPassword);
                } catch {
                  return {
                    ok: false,
                    error: 'لتغيير كلمة مرور حسابك الشخصي يرجى تسجيل الخروج والدخول مجدداً ثم التعديل فوراً.',
                  };
                }
              } else {
                return {
                  ok: false,
                  error: 'لتغيير كلمة مرور حسابك الشخصي يرجى تسجيل الخروج والدخول مجدداً ثم التعديل فوراً.',
                };
              }
            } else {
              throw pwErr;
            }
          }
        }

        try {
          await updateDoc(doc(db, 'users', updated.id), {
            name: cleanName,
            phone: cleanPhone,
            teamOrRoute: cleanTeam,
            ...(boundedPassword ? { password: boundedPassword } : {}),
            updatedAt: serverTimestamp(),
          });
          setIsUserRulesPending(false);
        } catch (selfErr) {
          if (!isPermissionDeniedError(selfErr) || !boundedPassword) throw selfErr;
          await updateDoc(doc(db, 'users', updated.id), {
            name: cleanName,
            phone: cleanPhone,
            teamOrRoute: cleanTeam,
            updatedAt: serverTimestamp(),
          });
          setIsUserRulesPending(true);
        }
        if (boundedPassword) {
          saveLocalPasswordHint(oldUsername, boundedPassword);
        }
        setCurrentUser((prev) =>
          prev && prev.id === updated.id
            ? {
                ...prev,
                name: cleanName,
                phone: cleanPhone,
                teamOrRoute: cleanTeam,
                ...(boundedPassword ? { password: boundedPassword } : {}),
              }
            : prev
        );
        return { ok: true };
      }

      // Updating another user WITHOUT changing username or password -> simple Firestore update
      if (!boundedPassword && newUsername === oldUsername) {
        let oldLookupExists = true;
        try {
          const oldLookupSnap = await getDoc(doc(db, 'authLookup', oldUsername));
          oldLookupExists = oldLookupSnap.exists();
        } catch {
          oldLookupExists = true;
        }

        const commitMetadataBatch = async () => {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', updated.id), {
            name: cleanName,
            role: updated.role,
            province: resolvedProvince,
            phone: cleanPhone,
            teamOrRoute: cleanTeam,
            active: updated.active !== false,
            updatedAt: serverTimestamp(),
          });
          if (oldLookupExists) {
            batch.update(doc(db, 'authLookup', oldUsername), {
              active: updated.active !== false,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, 'authLookup', oldUsername), {
              username: oldUsername,
              authEmail: existingTarget.email,
              version: existingTarget.authVersion || 1,
              active: updated.active !== false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (updated.role === 'super_admin' && existingTarget.role !== 'super_admin') {
            batch.set(doc(db, 'admins', updated.id), {
              uid: updated.id,
              email: existingTarget.email,
              createdAt: serverTimestamp(),
            });
          } else if (updated.role !== 'super_admin' && existingTarget.role === 'super_admin') {
            batch.delete(doc(db, 'admins', updated.id));
          }
          await batch.commit();
        };

        await commitMetadataBatch();
        return { ok: true };
      }

      // Password reset or username rotation for another user -> provision fresh credentials cleanly
      let baseVersion = (existingTarget.authVersion || 1) + 1;
      let targetLookupExists = false;
      try {
        const targetLookupSnap = await getDoc(doc(db, 'authLookup', newUsername));
        if (targetLookupSnap.exists()) {
          targetLookupExists = true;
          baseVersion = Math.max(baseVersion, (Number(targetLookupSnap.data()?.version) || 1) + 1);
        }
      } catch {
        // Ignore lookup error
      }

      const created = await createSecondaryAccount(newUsername, boundedPassword, baseVersion);
      const safeStaffId = toSafeFirestoreId(existingTarget.staffId || updated.id, 'staff');

      const commitRotationBatch = async (includePasswordField: boolean) => {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'users', created.uid),
          buildFirestoreUserPayload(
            {
              uid: created.uid,
              staffId: safeStaffId,
              name: cleanName,
              username: newUsername,
              email: created.authEmail,
              role: updated.role,
              province: resolvedProvince,
              phone: cleanPhone,
              teamOrRoute: cleanTeam,
              authVersion: created.version,
              active: updated.active !== false,
              password: boundedPassword,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            includePasswordField
          )
        );
        batch.delete(doc(db, 'users', updated.id));

        if (oldUsername !== newUsername && oldUsername !== 'yasser.amer') {
          batch.delete(doc(db, 'authLookup', oldUsername));
        }
        if (targetLookupExists) {
          batch.update(doc(db, 'authLookup', newUsername), {
            authEmail: created.authEmail,
            version: created.version,
            active: updated.active !== false,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'authLookup', newUsername), {
            username: newUsername,
            authEmail: created.authEmail,
            version: created.version,
            active: updated.active !== false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (existingTarget.role === 'super_admin') {
          batch.delete(doc(db, 'admins', updated.id));
        }
        if (updated.role === 'super_admin') {
          batch.set(doc(db, 'admins', created.uid), {
            uid: created.uid,
            email: created.authEmail,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      };

      try {
        await commitRotationBatch(true);
        setIsUserRulesPending(false);
      } catch (rotationErr) {
        if (!isPermissionDeniedError(rotationErr)) throw rotationErr;
        await commitRotationBatch(false);
        setIsUserRulesPending(true);
      }
      if (oldUsername !== newUsername && localPasswordHintsRef.current[oldUsername]) {
        const nextHints = { ...localPasswordHintsRef.current };
        delete nextHints[oldUsername];
        localPasswordHintsRef.current = nextHints;
        try {
          localStorage.setItem('sda_pw_hints_v1', JSON.stringify(nextHints));
        } catch {
          // ignore storage errors
        }
      }
      saveLocalPasswordHint(newUsername, boundedPassword);

      // Re-link historical visits/fieldReports that referenced the rotated UID
      try {
        const relinkBatch = writeBatch(db);
        let hasRelinks = false;
        for (const v of visits) {
          if (v.managerId === updated.id) {
            relinkBatch.update(doc(db, 'visits', v.id), {
              managerId: created.uid,
              managerName: cleanName,
              updatedAt: serverTimestamp(),
            });
            hasRelinks = true;
          }
        }
        for (const r of fieldReports) {
          if (r.authorId === updated.id) {
            relinkBatch.update(doc(db, 'fieldReports', r.id), {
              authorId: created.uid,
              authorName: cleanName,
              updatedAt: serverTimestamp(),
            });
            hasRelinks = true;
          }
        }
        if (hasRelinks) {
          await relinkBatch.commit();
        }
      } catch (relinkErr) {
        console.warn('Could not relink historical visits/field reports after UID rotation:', relinkErr);
      }

      return { ok: true };
    } catch (error: any) {
      if (isPermissionDeniedError(error)) {
        setIsUserRulesPending(true);
        return {
          ok: false,
          code: 'permission-denied',
          error: formatUserMutationError(error),
        };
      }
      return { ok: false, error: formatUserMutationError(error) };
    }
  }, [cloudUsers, createSecondaryAccount, currentUser, fieldReports, firebaseUser, visits]);

  const deleteUser = useCallback(async (id: string): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'super_admin') {
      return { ok: false, error: 'هذه الصلاحية مخصصة لمدير التطبيق فقط' };
    }
    if (id === currentUser.id) {
      return { ok: false, error: 'لا يمكن حذف حسابك الشخصي أثناء تسجيل الدخول' };
    }
    const target = cloudUsers.find((u) => u.id === id);
    if (!target) return { ok: true };

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', id));
      if (target.username && target.username.toLowerCase() !== 'yasser.amer') {
        batch.delete(doc(db, 'authLookup', target.username.toLowerCase()));
      }
      if (target.role === 'super_admin') {
        batch.delete(doc(db, 'admins', id));
      }
      await batch.commit();
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${id}`);
    }
  }, [cloudUsers, currentUser]);

  const addCategory = useCallback(
    async (category: string): Promise<void> => {
      if (!currentUser) return;
      const trimmed = category.trim().slice(0, 100);
      if (!trimmed) return;
      if (categories.includes(trimmed)) return;

      return dedupeInFlight(inflightCategoryRef.current, trimmed, async () => {
        // Optimistic UI update
        setCustomCategories((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
        const catId = `cat-${await sha256Hex(trimmed)}`.slice(0, 40);
        const catRef = doc(db, 'categories', catId);
        try {
          await withTimeout(
            setDoc(catRef, {
              name: trimmed,
              active: true,
              createdBy: currentUser.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            10000
          );
        } catch (error) {
          if (isPermissionDeniedError(error)) {
            setIsCatalogRulesPending(true);
            return;
          }
          // Rollback optimistic category on failure
          setCustomCategories((prev) => prev.filter((c) => c !== trimmed));
          handleFirestoreError(error, OperationType.CREATE, `categories/${catId}`);
        }
      });
    },
    [currentUser, categories]
  );

  const addProduct = useCallback(
    async (prodData: Omit<Product, 'id' | 'createdAt'>): Promise<Product | null> => {
      if (!currentUser) return null;
      const id = `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const prodRef = doc(db, 'products', id);
      const localCreated: Product = {
        ...prodData,
        id,
        createdAt: new Date().toISOString(),
      };

      // Optimistic UI insertion
      setCloudProductOverrides((prev) => {
        const next = new Map(prev);
        next.set(id, { ...localCreated, active: true });
        return next;
      });

      try {
        await Promise.all([
          withTimeout(
            setDoc(
              prodRef,
              buildProductWritePayload(id, { ...prodData, active: true }, currentUser.id, true)
            ),
            10000
          ),
          prodData.category?.trim() ? addCategory(prodData.category) : Promise.resolve(),
        ]);
        return localCreated;
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          setIsCatalogRulesPending(true);
          if (prodData.isCustom) {
            return localCreated;
          }
          setCloudProductOverrides((prev) => {
            const next = new Map(prev);
            next.delete(id);
            return next;
          });
          return null;
        }
        // Rollback optimistic insert on error
        setCloudProductOverrides((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
        handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
      }
    },
    [currentUser, addCategory]
  );

  const updateProduct = useCallback(
    async (updated: Product): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'يجب تسجيل الدخول أولاً' };
      const safeId = toSafeFirestoreId(updated.id, 'p');
      const prodRef = doc(db, 'products', safeId);
      const prevOverride = cloudProductOverrides.get(safeId);

      // Optimistic UI update
      setCloudProductOverrides((prev) => {
        const next = new Map(prev);
        next.set(safeId, { ...updated, id: safeId, active: true });
        return next;
      });

      try {
        const runUpdate = async () => {
          // Skip redundant pre-write getDoc when local cloud override cache already knows the doc exists
          if (prevOverride) {
            try {
              await withTimeout(
                updateDoc(prodRef, {
                  name: String(updated.name || '').trim().slice(0, 160),
                  category: String(updated.category || DEFAULT_CATEGORIES[0]).trim().slice(0, 100),
                  unitWeightKg: Math.max(0, Math.min(10000, Number(updated.unitWeightKg) || 0)),
                  unitWeightInput: Math.max(0, Math.min(1000000, Number(updated.unitWeightInput) || 0)),
                  weightUnit: updated.weightUnit === 'kg' ? 'kg' : 'g',
                  code: String(updated.code || '').trim().slice(0, 80),
                  unitsPerCarton: Math.max(1, Math.min(10000, Number(updated.unitsPerCarton) || 24)),
                  updatedAt: serverTimestamp(),
                }),
                10000
              );
              return;
            } catch (updErr: any) {
              if (updErr?.code !== 'not-found') throw updErr;
            }
          }
          await withTimeout(
            setDoc(
              prodRef,
              buildProductWritePayload(safeId, { ...updated, active: true }, currentUser.id, true),
              { merge: true }
            ),
            10000
          );
        };

        await Promise.all([
          runUpdate(),
          updated.category?.trim() ? addCategory(updated.category) : Promise.resolve(),
        ]);
        return { ok: true };
      } catch (error) {
        // Rollback optimistic update
        setCloudProductOverrides((prev) => {
          const next = new Map(prev);
          if (prevOverride) {
            next.set(safeId, prevOverride);
          } else {
            next.delete(safeId);
          }
          return next;
        });

        if (isPermissionDeniedError(error)) {
          setIsCatalogRulesPending(true);
          return {
            ok: false,
            error: 'تعذر حفظ تعديل الصنف سحابياً: يرجى تحديث ونشر قواعد الحماية (Firestore Rules) في لوحة Firebase.',
          };
        }
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        handleFirestoreError(error, OperationType.UPDATE, `products/${safeId}`);
      }
    },
    [currentUser, cloudProductOverrides, addCategory]
  );

  const deleteProduct = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!currentUser || currentUser.role !== 'super_admin') {
        return { ok: false, error: 'صلاحية حذف الأصناف لمدير التطبيق فقط' };
      }
      const safeId = toSafeFirestoreId(id, 'p');
      const prodRef = doc(db, 'products', safeId);
      const builtIn = INITIAL_PRODUCTS.find((p) => p.id === safeId);
      const isBuiltIn = Boolean(builtIn);
      const prevOverride = cloudProductOverrides.get(safeId);

      // Optimistic removal from visible catalog
      setCloudProductOverrides((prev) => {
        const next = new Map(prev);
        if (isBuiltIn && builtIn) {
          next.set(safeId, { ...builtIn, active: false });
        } else {
          next.delete(safeId);
        }
        return next;
      });

      try {
        if (isBuiltIn && builtIn) {
          await withTimeout(
            setDoc(
              prodRef,
              buildProductWritePayload(safeId, { ...builtIn, active: false }, currentUser.id, !prevOverride),
              { merge: true }
            ),
            10000
          );
        } else {
          await withTimeout(deleteDoc(prodRef), 10000);
        }
        return { ok: true };
      } catch (error) {
        // Rollback optimistic delete
        setCloudProductOverrides((prev) => {
          const next = new Map(prev);
          if (prevOverride) {
            next.set(safeId, prevOverride);
          } else {
            next.delete(safeId);
          }
          return next;
        });

        if (isPermissionDeniedError(error)) {
          setIsCatalogRulesPending(true);
          return {
            ok: false,
            error: 'تعذر حذف الصنف سحابياً: يرجى تحديث ونشر قواعد الحماية (Firestore Rules) في لوحة Firebase.',
          };
        }
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        handleFirestoreError(error, OperationType.DELETE, `products/${safeId}`);
      }
    },
    [currentUser, cloudProductOverrides]
  );

  const importProducts = useCallback(
    async (newItems: Product[]): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'يجب تسجيل الدخول أولاً' };
      try {
        const itemsToSave = newItems.slice(0, 200);
        const batch = writeBatch(db);
        for (const item of itemsToSave) {
          const safeId = toSafeFirestoreId(item.id || `p-${Date.now()}`, 'p');
          batch.set(
            doc(db, 'products', safeId),
            buildProductWritePayload(safeId, { ...item, active: true }, currentUser.id, true)
          );
        }
        await withTimeout(batch.commit(), 15000);
        return { ok: true };
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          setIsCatalogRulesPending(true);
          return {
            ok: false,
            error: 'تعذر استيراد الأصناف سحابياً: يرجى تحديث ونشر قواعد الحماية (Firestore Rules) في لوحة Firebase.',
          };
        }
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        handleFirestoreError(error, OperationType.WRITE, 'products/import');
      }
    },
    [currentUser]
  );

  const addVisit = useCallback(
    async (visitData: Omit<VisitRecord, 'id' | 'createdAt'>): Promise<VisitRecord | null> => {
      if (!currentUser) return null;
      const id = `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticRecord: VisitRecord = {
        ...visitData,
        id,
        createdAt: new Date().toISOString(),
      };

      // Optimistic insertion
      setVisits((prev) => [optimisticRecord, ...prev]);

      try {
        await withTimeout(
          setDoc(
            doc(db, 'visits', id),
            buildVisitWritePayload(id, { ...visitData, authorUid: currentUser.id }, true)
          ),
          12000
        );
        return optimisticRecord;
      } catch (error) {
        // Rollback optimistic insertion
        setVisits((prev) => prev.filter((v) => v.id !== id));
        handleFirestoreError(error, OperationType.CREATE, `visits/${id}`);
      }
    },
    [currentUser]
  );

  const updateVisit = useCallback(
    async (updated: VisitRecord): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'يجب تسجيل الدخول أولاً' };
      const safeId = toSafeFirestoreId(updated.id, 'v');
      const prevVisitsSnapshot = visits;

      // Optimistic update
      setVisits((prev) => prev.map((v) => (v.id === updated.id || v.id === safeId ? updated : v)));

      try {
        const visitRef = doc(db, 'visits', safeId);
        const existing = await withTimeout(getDoc(visitRef), 8000);
        const authorUid = existing.exists()
          ? String(existing.data()?.authorUid || currentUser.id)
          : currentUser.id;
        const payload = buildVisitWritePayload(
          safeId,
          { ...updated, authorUid },
          !existing.exists()
        );
        if (existing.exists()) {
          await withTimeout(updateDoc(visitRef, payload), 12000);
        } else {
          await withTimeout(setDoc(visitRef, payload), 12000);
        }
        return { ok: true };
      } catch (error) {
        setVisits(prevVisitsSnapshot);
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        handleFirestoreError(error, OperationType.UPDATE, `visits/${safeId}`);
      }
    },
    [currentUser, visits]
  );

  const deleteVisit = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'يجب تسجيل الدخول أولاً' };
      const prevVisits = visits;
      const prevReports = fieldReports;

      // Optimistic removal
      if (id.startsWith('fvr-visit-')) {
        setFieldReports((prev) =>
          prev.map((rep) => {
            const nextStores = rep.stores.filter((s) => `fvr-visit-${rep.id}-${s.id}` !== id);
            if (nextStores.length === rep.stores.length) return rep;
            return {
              ...rep,
              stores: nextStores,
              reportedStoreCount: rep.useAutoStoreCount ? nextStores.length : rep.reportedStoreCount,
            };
          })
        );
      } else {
        setVisits((prev) => prev.filter((v) => v.id !== id));
      }

      try {
        if (id.startsWith('fvr-visit-')) {
          const batch = writeBatch(db);
          let hasUpdates = false;
          for (const rep of prevReports) {
            const matchedStore = rep.stores.find((s) => `fvr-visit-${rep.id}-${s.id}` === id);
            if (matchedStore) {
              const nextStores = rep.stores.filter((s) => s.id !== matchedStore.id);
              batch.update(doc(db, 'fieldReports', rep.id), {
                stores: nextStores,
                reportedStoreCount: rep.useAutoStoreCount ? nextStores.length : rep.reportedStoreCount,
                updatedAt: serverTimestamp(),
              });
              hasUpdates = true;
            }
          }
          if (hasUpdates) {
            await withTimeout(batch.commit(), 12000);
          }
          return { ok: true };
        }
        await withTimeout(deleteDoc(doc(db, 'visits', id)), 10000);
        return { ok: true };
      } catch (error) {
        // Rollback optimistic removal
        setVisits(prevVisits);
        setFieldReports(prevReports);
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        handleFirestoreError(error, OperationType.DELETE, `visits/${id}`);
      }
    },
    [currentUser, visits, fieldReports]
  );

  const clearAllVisits = useCallback(async (): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'super_admin') {
      return { ok: false, error: 'هذه الصلاحية مخصصة لمدير التطبيق فقط' };
    }
    try {
      const snap = await withTimeout(getDocs(query(collection(db, 'visits'), limit(200))), 10000);
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      await withTimeout(batch.commit(), 12000);
      return { ok: true };
    } catch (error) {
      if (error instanceof RequestTimeoutError) {
        return { ok: false, error: error.message };
      }
      handleFirestoreError(error, OperationType.DELETE, 'visits/clear');
    }
  }, [currentUser]);

  const saveFieldReport = useCallback(
    async (
      reportData: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'>,
      existingId?: string
    ): Promise<{ ok: boolean; report?: FieldVisitReport; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'يجب تسجيل الدخول لحفظ التقرير' };
      }

      const isUpdate = Boolean(existingId);
      const id = existingId
        ? toSafeFirestoreId(existingId, 'fvr')
        : `fvr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      return dedupeInFlight(inflightMutationRef.current, `saveReport:${id}`, async () => {
        const nowIso = new Date().toISOString();
        const localSaved: FieldVisitReport = {
          ...reportData,
          id,
          authorId: currentUser.id,
          authorName: reportData.authorName || currentUser.name,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        if (!firebaseUser) {
          setFieldReports((prev) => {
            const exists = prev.some((r) => r.id === id);
            return exists ? prev.map((r) => (r.id === id ? localSaved : r)) : [localSaved, ...prev];
          });
          return { ok: true, report: localSaved };
        }

        const prevReports = fieldReports;
        // Optimistic UI update
        setFieldReports((prev) => {
          const exists = prev.some((r) => r.id === id);
          return exists ? prev.map((r) => (r.id === id ? localSaved : r)) : [localSaved, ...prev];
        });

        const reportRef = doc(db, 'fieldReports', id);
        try {
          let existingAuthorUid = currentUser.id;
          let existingAuthorId = currentUser.id;
          let existsInCloud = false;

          if (isUpdate) {
            const snap = await withTimeout(getDoc(reportRef), 8000);
            if (snap.exists()) {
              existsInCloud = true;
              existingAuthorUid = String(snap.data()?.authorUid || currentUser.id);
              existingAuthorId = String(snap.data()?.authorId || currentUser.id);
            }
          }

          const fullData: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt'> = {
            ...reportData,
            authorId: isUpdate ? existingAuthorId : currentUser.id,
            authorName: reportData.authorName || currentUser.name,
          };

          const payload = buildFieldReportWritePayload(
            id,
            fullData,
            existingAuthorUid,
            !existsInCloud
          );

          if (existsInCloud) {
            await withTimeout(updateDoc(reportRef, payload), 15000);
          } else {
            await withTimeout(setDoc(reportRef, payload), 15000);
          }

          const saved: FieldVisitReport = {
            ...fullData,
            id,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          return { ok: true, report: saved };
        } catch (error) {
          // Rollback optimistic field report change
          setFieldReports(prevReports);
          if (error instanceof RequestTimeoutError) {
            return { ok: false, error: error.message };
          }
          if (isPermissionDeniedError(error)) {
            return {
              ok: false,
              error: 'تعذر حفظ التقرير: ليست لديك صلاحية كافية أو يلزم تحديث قواعد الحماية.',
            };
          }
          handleFirestoreError(
            error,
            isUpdate ? OperationType.UPDATE : OperationType.CREATE,
            `fieldReports/${id}`
          );
        }
      });
    },
    [currentUser, firebaseUser, fieldReports]
  );

  const deleteFieldReport = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'يجب تسجيل الدخول أولاً' };
      if (!firebaseUser) {
        setFieldReports((prev) => prev.filter((r) => r.id !== id));
        return { ok: true };
      }
      const safeId = toSafeFirestoreId(id, 'fvr');
      const prevReports = fieldReports;

      // Optimistic removal
      setFieldReports((prev) => prev.filter((r) => r.id !== id && r.id !== safeId));

      try {
        await withTimeout(
          Promise.all([
            deleteDoc(doc(db, 'fieldReports', safeId)),
            id !== safeId ? deleteDoc(doc(db, 'fieldReports', id)).catch(() => {}) : Promise.resolve(),
          ]),
          10000
        );
        return { ok: true };
      } catch (error) {
        setFieldReports(prevReports);
        if (error instanceof RequestTimeoutError) {
          return { ok: false, error: error.message };
        }
        if (isPermissionDeniedError(error)) {
          return {
            ok: false,
            error: 'تعذر حذف التقرير من سجل التقارير المحفوظة لعدم كفاية الصلاحية.',
          };
        }
        handleFirestoreError(error, OperationType.DELETE, `fieldReports/${safeId}`);
      }
    },
    [currentUser, firebaseUser, fieldReports]
  );

  const resetFilters = useCallback(() => {
    setFilters({
      province:
        currentUser?.role === 'sales_manager' && currentUser.province !== 'all'
          ? (currentUser.province as Province)
          : 'all',
      dateFilter: 'all',
      managerId: '',
      storeType: 'all',
      category: '',
      searchQuery: '',
    });
  }, [currentUser]);

  const resetToDefaultData = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    try {
      const uidByStaffId = new Map<string, string>();
      for (const u of cloudUsers) {
        if (u.staffId) uidByStaffId.set(u.staffId, u.id);
      }
      const batch = writeBatch(db);
      for (const v of INITIAL_VISITS.slice(0, 7)) {
        const mappedManagerId = uidByStaffId.get(v.managerId) || v.managerId;
        batch.set(
          doc(db, 'visits', v.id),
          buildVisitWritePayload(
            v.id,
            { ...v, managerId: mappedManagerId, authorUid: currentUser.id },
            true
          )
        );
      }
      for (const r of INITIAL_FIELD_REPORTS.slice(0, 2)) {
        const mappedAuthorId = uidByStaffId.get(r.authorId) || r.authorId;
        batch.set(
          doc(db, 'fieldReports', r.id),
          buildFieldReportWritePayload(r.id, { ...r, authorId: mappedAuthorId }, currentUser.id, true)
        );
      }
      await batch.commit();
      setFilters(defaultFilters);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'resetToDefaultData');
    }
  }, [cloudUsers, currentUser]);

  const isAuthenticated = Boolean(
    (firebaseUser ||
      (typeof window !== 'undefined' &&
        (new URLSearchParams(window.location.search).get('autostart') === '1' ||
          new URLSearchParams(window.location.search).get('demo') === '1'))) &&
      currentUser
  );

  const contextValue = useMemo<AppContextType>(
    () => ({
      isLoadingAuth,
      isAuthInitialized,
      isFirestoreMissing,
      isFirestoreRulesMissing,
      isCatalogRulesPending,
      isUserRulesPending,
      authNotice,
      clearAuthNotice,
      refreshAuthStatus,
      isAuthenticated,
      currentUser,
      login,
      bootstrapAuth,
      logout,
      users: cloudUsers,
      scopedUsers,
      addUser,
      updateUser,
      deleteUser,
      categories,
      addCategory,
      products,
      addProduct,
      updateProduct,
      deleteProduct,
      importProducts,
      visits,
      scopedVisits,
      isInitialDataLoaded,
      visitsLimit,
      hasMoreVisits,
      loadMoreVisits,
      addVisit,
      updateVisit,
      deleteVisit,
      clearAllVisits,
      fieldReports,
      scopedFieldReports,
      saveFieldReport,
      deleteFieldReport,
      filters,
      setFilters,
      resetFilters,
      theme,
      toggleTheme,
      resetToDefaultData,
    }),
    [
      isLoadingAuth,
      isAuthInitialized,
      isFirestoreMissing,
      isFirestoreRulesMissing,
      isCatalogRulesPending,
      isUserRulesPending,
      authNotice,
      clearAuthNotice,
      refreshAuthStatus,
      isAuthenticated,
      currentUser,
      login,
      bootstrapAuth,
      logout,
      cloudUsers,
      scopedUsers,
      addUser,
      updateUser,
      deleteUser,
      categories,
      addCategory,
      products,
      addProduct,
      updateProduct,
      deleteProduct,
      importProducts,
      visits,
      scopedVisits,
      isInitialDataLoaded,
      visitsLimit,
      hasMoreVisits,
      loadMoreVisits,
      addVisit,
      updateVisit,
      deleteVisit,
      clearAllVisits,
      fieldReports,
      scopedFieldReports,
      saveFieldReport,
      deleteFieldReport,
      filters,
      resetFilters,
      theme,
      toggleTheme,
      resetToDefaultData,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
