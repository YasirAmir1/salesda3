import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { paginateItems } from './src/utils/performanceUtils.ts';
import type {
  FieldVisitMatrixRow,
  FieldVisitPhoto,
  FieldVisitReport,
  FieldVisitStoreColumn,
  MatrixCellStatus,
  Product,
  Province,
  StoreType,
  UnavailableVisitItem,
  User,
  UserRole,
  VisitItem,
  VisitPhoto,
  VisitRecord,
} from './src/types/index.ts';
import { DEFAULT_CATEGORIES } from './src/types/index.ts';
import {
  INITIAL_FIELD_REPORTS,
  INITIAL_PRODUCTS,
  INITIAL_USERS,
  INITIAL_VISITS,
} from './src/data/mockData.ts';

interface StoredUser extends User {
  passwordSalt: string | null;
  passwordHash: string | null;
  plainPassword?: string;
}

interface AppStoreState {
  authInitialized: boolean;
  users: StoredUser[];
  categories: string[];
  products: Product[];
  visits: VisitRecord[];
  fieldReports: FieldVisitReport[];
}

interface AuthRequest extends Request {
  user?: StoredUser;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'sda-store.json');
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

const VALID_PROVINCES: Province[] = ['تكريت', 'الأنبار', 'ديالى'];
const VALID_STORE_TYPES: StoreType[] = ['جملة', 'مفرد', 'مول'];
const VALID_ROLES: UserRole[] = ['super_admin', 'sda_manager', 'sales_manager'];
const VALID_CELL_STATUSES: MatrixCellStatus[] = ['available', 'ordered', 'shortage', 'unavailable'];

// ---- Crypto helpers (scrypt + HMAC-SHA256 + timingSafeEqual) ----
function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyEnvPasscode(password: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(user: StoredUser): string {
  const payload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): { uid: string; role: UserRole; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload?.uid || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function sanitizeUser(u: StoredUser): User {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    province: u.province,
    phone: u.phone,
    teamOrRoute: u.teamOrRoute,
    avatar: u.avatar,
    active: u.active,
  };
}

function cloneFieldReport(r: FieldVisitReport): FieldVisitReport {
  return {
    ...r,
    activities: [...r.activities],
    threats: [...r.threats],
    recommendations: [...r.recommendations],
    stores: r.stores.map((s) => ({
      ...s,
      photos: Array.isArray(s.photos) ? s.photos.map((p) => ({ ...p })) : [],
    })),
    matrixRows: r.matrixRows.map((row) => ({ ...row })),
    matrixCells: { ...r.matrixCells },
    photos: r.photos.map((p) => ({ ...p })),
  };
}

function createInitialStore(): AppStoreState {
  return {
    authInitialized: false,
    users: INITIAL_USERS.map((u) => ({
      ...u,
      passwordSalt: null,
      passwordHash: null,
      plainPassword: 'password123',
    })),
    categories: [...DEFAULT_CATEGORIES],
    products: INITIAL_PRODUCTS.map((p) => ({ ...p })),
    visits: INITIAL_VISITS.map((v) => ({ ...v })),
    fieldReports: INITIAL_FIELD_REPORTS.map(cloneFieldReport),
  };
}

function loadStore(): AppStoreState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AppStoreState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.visits)) {
        if (!Array.isArray(parsed.fieldReports)) {
          parsed.fieldReports = INITIAL_FIELD_REPORTS.map(cloneFieldReport);
        } else {
          const seedMap = new Map(INITIAL_FIELD_REPORTS.map((r) => [r.id, r]));
          parsed.fieldReports = parsed.fieldReports.map((rep) => {
            const seedRep = seedMap.get(rep.id);
            if (!seedRep) return rep;
            const seedStoreMap = new Map(seedRep.stores.map((s) => [s.id, s]));
            return {
              ...rep,
              stores: rep.stores.map((s) => {
                const seedStore = seedStoreMap.get(s.id);
                if (!seedStore) return s;
                return {
                  ...s,
                  visitDate: s.visitDate || seedStore.visitDate,
                  storeType: s.storeType || seedStore.storeType,
                  ownerName: s.ownerName !== undefined ? s.ownerName : seedStore.ownerName,
                  phone: s.phone !== undefined ? s.phone : seedStore.phone,
                  activities: Array.isArray(s.activities) ? s.activities : seedStore.activities ? [...seedStore.activities] : undefined,
                  threats: Array.isArray(s.threats) ? s.threats : seedStore.threats ? [...seedStore.threats] : undefined,
                  recommendations: Array.isArray(s.recommendations) ? s.recommendations : seedStore.recommendations ? [...seedStore.recommendations] : undefined,
                  availableItems: Array.isArray(s.availableItems) ? s.availableItems : seedStore.availableItems ? seedStore.availableItems.map((i) => ({ ...i })) : undefined,
                  unavailableItems: Array.isArray(s.unavailableItems) ? s.unavailableItems : seedStore.unavailableItems ? seedStore.unavailableItems.map((u) => ({ ...u })) : undefined,
                  photos: Array.isArray(s.photos) ? s.photos : seedStore.photos ? seedStore.photos.map((p) => ({ ...p })) : [],
                };
              }),
            };
          });
        }
        return parsed;
      }
    }
  } catch {
    // Fall back cleanly to fresh initial state if file is unreadable
  }
  return createInitialStore();
}

function persistStore(state: AppStoreState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

const store: AppStoreState = loadStore();

function syncFieldReportVisits(report: FieldVisitReport, current?: StoredUser) {
  const prefix = `fvr-visit-${report.id}-`;
  store.visits = store.visits.filter((v) => !v.id.startsWith(prefix));

  const newVisits: VisitRecord[] = report.stores.map((storeCol) => {
    const items = storeCol.availableItems || [];
    const unavailableItems = storeCol.unavailableItems || [];
    const totalItemsCount = items.reduce((sum, i) => sum + i.qty, 0);
    const totalWeightKg = Math.round(items.reduce((sum, i) => sum + i.totalWeightKg, 0) * 1000) / 1000;

    return {
      id: `${prefix}${storeCol.id}`,
      customerName: storeCol.storeName,
      ownerName: storeCol.ownerName || '',
      phone: storeCol.phone || '',
      storeType: storeCol.storeType || 'مفرد',
      province: report.province,
      managerId: report.authorId || current?.id || 'unknown',
      managerName: report.authorName || current?.name || 'مدير المبيعات',
      date: storeCol.visitDate || report.date,
      timestamp: report.createdAt || new Date().toISOString(),
      items,
      unavailableItems,
      visitPhotos: (storeCol.photos || []).map((p) => ({
        id: p.id,
        dataUrl: p.dataUrl,
        caption: p.caption || 'صورة زيارة المحل',
      })),
      availablePhotos: [],
      unavailablePhotos: [],
      totalWeightKg,
      totalItemsCount,
      notes: storeCol.note || '',
      createdAt: report.createdAt || new Date().toISOString(),
    };
  });

  store.visits = [...newVisits, ...store.visits];
}

// Sync all field reports on startup so visits table always includes them
for (const rep of store.fieldReports) {
  syncFieldReportVisits(rep);
}

// ---- Scoping & RBAC helpers (mirrors src/utils/visitLogic.ts) ----
function scopeVisits(visits: VisitRecord[], user: User): VisitRecord[] {
  if (user.role === 'super_admin' || user.role === 'sda_manager') {
    return visits;
  }
  if (user.role === 'sales_manager') {
    return visits.filter((v) => v.managerId === user.id || v.province === user.province);
  }
  return [];
}

function scopeUsers(users: StoredUser[], user: User): User[] {
  if (user.role === 'super_admin') {
    return users.map(sanitizeUser);
  }
  if (user.role === 'sda_manager') {
    return users
      .filter((u) => u.role === 'sales_manager' || u.id === user.id)
      .map(sanitizeUser);
  }
  if (user.role === 'sales_manager') {
    return users.filter((u) => u.id === user.id).map(sanitizeUser);
  }
  return [];
}

function scopeFieldReports(reports: FieldVisitReport[], user: User): FieldVisitReport[] {
  if (user.role === 'super_admin' || user.role === 'sda_manager') {
    return reports;
  }
  if (user.role === 'sales_manager') {
    return reports.filter((r) => r.province === user.province || r.authorId === user.id);
  }
  return [];
}

function canEditFieldReport(report: FieldVisitReport, user: User): boolean {
  if (user.role === 'super_admin' || user.role === 'sda_manager') return true;
  if (user.role === 'sales_manager') {
    return report.authorId === user.id || report.province === user.province;
  }
  return false;
}

function canDeleteFieldReportServer(report: FieldVisitReport, user: User): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role === 'sales_manager') {
    return report.authorId === user.id || report.province === user.province;
  }
  return false;
}

function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2_500_000) return null;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/assets\/[A-Za-z0-9/_.-]+\.(png|jpe?g|webp)$/i.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  return null;
}

function sanitizeNarrativeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 400))
    .filter(Boolean)
    .slice(0, 40);
}

function isUsernameFormatValid(username: string): boolean {
  return /^[a-z0-9._-]{3,40}$/.test(username);
}

function sanitizeVisitPhotos(raw: unknown, defaultCaption: string): VisitPhoto[] {
  if (!Array.isArray(raw)) return [];
  const result: VisitPhoto[] = [];
  for (let i = 0; i < raw.length && result.length < 10; i++) {
    const item = raw[i] as Partial<VisitPhoto> | null | undefined;
    if (!item) continue;
    const dataUrl = sanitizePhotoUrl(item.dataUrl);
    if (!dataUrl) continue;
    result.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `vph-${Date.now()}-${i}`,
      dataUrl,
      caption:
        typeof item.caption === 'string' && item.caption.trim()
          ? item.caption.trim().slice(0, 220)
          : defaultCaption,
    });
  }
  return result;
}

// ---- Express setup (compression + timeouts + JSON parser) ----
const app = express();
app.disable('x-powered-by');

function shouldCompressContentType(ctHeader: string | number | string[] | undefined): boolean {
  if (!ctHeader) return false;
  const ct = Array.isArray(ctHeader) ? ctHeader.join(';') : String(ctHeader);
  return /^(text\/|application\/(json|javascript|ecmascript|xml|manifest\+json)|image\/svg\+xml)/i.test(
    ct
  );
}

app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'HEAD' || req.headers['x-no-compression']) {
    next();
    return;
  }
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const encoding: 'br' | 'gzip' | null = /\bbr\b/i.test(acceptEncoding)
    ? 'br'
    : /\bgzip\b/i.test(acceptEncoding)
    ? 'gzip'
    : null;
  if (!encoding) {
    next();
    return;
  }

  const origWrite = res.write.bind(res) as (...args: unknown[]) => boolean;
  const origEnd = res.end.bind(res) as (...args: unknown[]) => Response;
  let decided = false;
  let compressor: zlib.BrotliCompress | zlib.Gzip | null = null;

  const initCompressor = (firstChunkLen: number) => {
    decided = true;
    const contentLengthHeader = res.getHeader('Content-Length');
    const knownLength = contentLengthHeader ? Number(contentLengthHeader) : null;
    if (
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding') ||
      !shouldCompressContentType(res.getHeader('Content-Type')) ||
      (knownLength !== null && knownLength > 0 && knownLength < 1024) ||
      (knownLength === null && firstChunkLen > 0 && firstChunkLen < 1024 && !res.writableEnded)
    ) {
      return;
    }

    res.removeHeader('Content-Length');
    res.setHeader('Content-Encoding', encoding);
    res.vary('Accept-Encoding');

    compressor =
      encoding === 'br'
        ? zlib.createBrotliCompress({
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
          })
        : zlib.createGzip({ level: 6 });

    compressor.on('data', (chunk: Buffer) => {
      origWrite(chunk);
    });
    compressor.on('end', () => {
      origEnd();
    });
    compressor.on('error', () => {
      try {
        origEnd();
      } catch {
        // Ignore already closed stream
      }
    });
  };

  res.write = ((chunk: unknown, encodingOrCb?: unknown, cb?: unknown) => {
    const chunkLen = Buffer.isBuffer(chunk)
      ? chunk.length
      : typeof chunk === 'string'
      ? Buffer.byteLength(chunk)
      : 0;
    if (!decided) {
      initCompressor(chunkLen);
    }
    if (compressor) {
      return compressor.write(
        chunk as Buffer | string,
        typeof encodingOrCb === 'string' ? (encodingOrCb as BufferEncoding) : 'utf8',
        typeof encodingOrCb === 'function'
          ? (encodingOrCb as () => void)
          : typeof cb === 'function'
          ? (cb as () => void)
          : undefined
      );
    }
    return origWrite(chunk, encodingOrCb, cb);
  }) as Response['write'];

  res.end = ((chunk?: unknown, encodingOrCb?: unknown, cb?: unknown) => {
    const chunkLen = Buffer.isBuffer(chunk)
      ? chunk.length
      : typeof chunk === 'string'
      ? Buffer.byteLength(chunk)
      : 0;
    if (!decided) {
      initCompressor(chunkLen);
    }
    if (compressor) {
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        compressor.end(
          chunk as Buffer | string,
          typeof encodingOrCb === 'string' ? (encodingOrCb as BufferEncoding) : 'utf8',
          typeof encodingOrCb === 'function'
            ? (encodingOrCb as () => void)
            : typeof cb === 'function'
            ? (cb as () => void)
            : undefined
        );
      } else {
        compressor.end();
        if (typeof chunk === 'function') (chunk as () => void)();
      }
      return res;
    }
    return origEnd(chunk, encodingOrCb, cb);
  }) as Response['end'];

  next();
});

const API_REQUEST_TIMEOUT_MS = 15_000;
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  let timedOut = false;
  const timer = setTimeout(() => {
    if (!res.headersSent) {
      timedOut = true;
      res.status(504).json({
        error: 'انتهت مهلة معالجة الطلب على الخادم، يرجى المحاولة مجدداً',
      });
    }
  }, API_REQUEST_TIMEOUT_MS);

  res.on('finish', () => clearTimeout(timer));
  res.on('close', () => clearTimeout(timer));

  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (timedOut || res.headersSent) return res;
    clearTimeout(timer);
    return origJson(body);
  }) as Response['json'];

  next();
});

app.use(express.json({ limit: '20mb' }));

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً' });
    return;
  }
  const user = store.users.find((u) => u.id === payload.uid && u.active);
  if (!user) {
    res.status(401).json({ error: 'الحساب غير موجود أو غير نشط' });
    return;
  }
  req.user = user;
  next();
}

function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'super_admin') {
    res.status(403).json({ error: 'هذه الصلاحية مخصصة لمدير التطبيق (الأدمن) فقط' });
    return;
  }
  next();
}

// ---- Public Auth Routes ----
app.get('/api/auth/status', (_req: Request, res: Response) => {
  const envAdminConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  res.json({
    initialized: envAdminConfigured || store.authInitialized,
    envAdminConfigured,
  });
});

app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
  const envAdminConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  if (envAdminConfigured || store.authInitialized) {
    res.status(409).json({
      error: envAdminConfigured
        ? 'تم تفعيل رمز مرور المدير العام مسبقاً عبر إعدادات الأسرار (ADMIN_PASSCODE) في الخادم. يرجى تسجيل الدخول بحساب (yasser.amer) عبر شاشة الدخول.'
        : 'تم إعداد كلمات المرور وحفظها مسبقاً على الخادم. يرجى تسجيل الدخول باستخدام اسم المستخدم وكلمة المرور المعتمدة.',
      code: envAdminConfigured ? 'ENV_ADMIN_CONFIGURED' : 'ALREADY_INITIALIZED',
      initialized: true,
      envAdminConfigured,
    });
    return;
  }

  const body = req.body as {
    passwords?: Record<string, string>;
  };

  const passwords = body?.passwords;
  if (!passwords || typeof passwords !== 'object') {
    res.status(400).json({ error: 'يرجى إدخال كلمات المرور المطلوبة للحسابات' });
    return;
  }

  // Validate password for all initial accounts
  for (const u of store.users) {
    const pwd = typeof passwords[u.id] === 'string' ? passwords[u.id].trim() : '';
    if (pwd.length < 6) {
      res.status(400).json({
        error: `يجب أن تتكون كلمة مرور حساب (${u.name}) من 6 أحرف أو أرقام على الأقل`,
      });
      return;
    }
  }

  // Atomically hash and store all initial passwords
  for (const u of store.users) {
    const pwd = passwords[u.id].trim();
    const { salt, hash } = hashPassword(pwd);
    u.passwordSalt = salt;
    u.passwordHash = hash;
    u.plainPassword = pwd;
  }
  store.authInitialized = true;
  persistStore(store);

  const adminUser = store.users.find((u) => u.role === 'super_admin') || store.users[0];
  const token = signSessionToken(adminUser);

  res.status(201).json({
    token,
    user: sanitizeUser(adminUser),
    users: scopeUsers(store.users, adminUser),
    categories: store.categories,
    products: store.products,
    visits: scopeVisits(store.visits, adminUser),
    fieldReports: scopeFieldReports(store.fieldReports, adminUser),
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
    return;
  }

  const user = store.users.find((u) => u.username.toLowerCase() === username && u.active);
  if (!user) {
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    return;
  }

  const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
  let isValid = false;

  if (user.role === 'super_admin' && envAdminPasscode) {
    isValid = verifyEnvPasscode(password, envAdminPasscode);
  } else if (user.passwordSalt && user.passwordHash) {
    isValid = verifyPassword(password, user.passwordSalt, user.passwordHash);
  }

  if (!isValid) {
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    return;
  }

  const token = signSessionToken(user);
  res.json({
    token,
    user: sanitizeUser(user),
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  res.json({ user: sanitizeUser(req.user!) });
});

// ---- Protected App Data ----
app.get('/api/data', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const fieldsMode = req.query.fields === 'summary' ? 'summary' : 'full';
  const rawPage = Number(req.query.page);
  const rawLimit = Number(req.query.limit);
  const hasPagination =
    Number.isFinite(rawPage) && rawPage > 0 && Number.isFinite(rawLimit) && rawLimit > 0;

  let visitsPayload = scopeVisits(store.visits, current);
  let fieldReportsPayload = scopeFieldReports(store.fieldReports, current);

  if (fieldsMode === 'summary') {
    visitsPayload = visitsPayload.map((v) => ({
      ...v,
      visitPhotos: [],
      availablePhotos: [],
      unavailablePhotos: [],
    }));
    fieldReportsPayload = fieldReportsPayload.map((r) => ({
      ...r,
      photos: [],
      stores: r.stores.map((s) => ({ ...s, photos: [] })),
    }));
  }

  let pagination:
    | {
        visits: {
          page: number;
          pageSize: number;
          totalItems: number;
          totalPages: number;
          hasNextPage: boolean;
          hasPrevPage: boolean;
        };
      }
    | undefined;

  if (hasPagination) {
    const pagedVisits = paginateItems(visitsPayload, rawPage, Math.min(rawLimit, 500));
    visitsPayload = pagedVisits.items;
    pagination = {
      visits: {
        page: pagedVisits.currentPage,
        pageSize: pagedVisits.pageSize,
        totalItems: pagedVisits.totalItems,
        totalPages: pagedVisits.totalPages,
        hasNextPage: pagedVisits.hasNext,
        hasPrevPage: pagedVisits.hasPrev,
      },
    };
  }

  res.json({
    user: sanitizeUser(current),
    users: scopeUsers(store.users, current),
    categories: store.categories,
    products: store.products,
    visits: visitsPayload,
    fieldReports: fieldReportsPayload,
    ...(pagination ? { pagination } : {}),
  });
});

// ---- Visits CRUD ----
app.post('/api/visits', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const body = req.body as Partial<VisitRecord>;

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  if (!customerName) {
    res.status(400).json({ error: 'يرجى إدخال اسم المحل أو الزبون' });
    return;
  }

  const storeType = body.storeType as StoreType;
  if (!VALID_STORE_TYPES.includes(storeType)) {
    res.status(400).json({ error: 'نوع المحل غير صالح' });
    return;
  }

  // Enforce branch manager's province strictly
  const requestedProvince = body.province as Province;
  const province: Province =
    current.role === 'sales_manager' && current.province !== 'all'
      ? current.province
      : VALID_PROVINCES.includes(requestedProvince)
      ? requestedProvince
      : 'تكريت';

  const date =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : new Date().toISOString().split('T')[0];

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const rawUnavailable = Array.isArray(body.unavailableItems) ? body.unavailableItems : [];

  const sanitizedItems: VisitItem[] = rawItems
    .filter(
      (item): item is VisitItem =>
        Boolean(item) &&
        typeof item.productName === 'string' &&
        item.productName.trim().length > 0 &&
        Number(item.qty) >= 0 &&
        Number(item.unitWeightKg) > 0
    )
    .map((item) => {
      const qty = Math.round(Number(item.qty));
      const unitWeightKg = Number(item.unitWeightKg);
      const totalWeightKg = Math.round(qty * unitWeightKg * 1000) / 1000;
      return {
        productId: String(item.productId || `custom-${Date.now()}`),
        productName: item.productName.trim(),
        category: typeof item.category === 'string' && item.category.trim() ? item.category.trim() : 'أصناف متنوعة',
        qty,
        unitWeightKg,
        totalWeightKg,
        unitsPerCarton: item.unitsPerCarton ? Number(item.unitsPerCarton) : undefined,
      };
    });

  const sanitizedUnavailable: UnavailableVisitItem[] = rawUnavailable
    .filter(
      (u): u is UnavailableVisitItem =>
        Boolean(u) &&
        typeof u.reason === 'string' &&
        u.reason.trim().length > 0 &&
        ((typeof u.category === 'string' && u.category.trim().length > 0) ||
          (typeof u.productName === 'string' && u.productName.trim().length > 0))
    )
    .map((u, idx) => ({
      productId: String(u.productId || `unavail-${Date.now()}-${idx}`),
      productName: typeof u.productName === 'string' ? u.productName.trim() : '',
      category:
        typeof u.category === 'string' && u.category.trim()
          ? u.category.trim()
          : 'أصناف متنوعة',
      reason: u.reason.trim(),
    }));

  const visitPhotos = sanitizeVisitPhotos(body.visitPhotos, 'صورة توثيقية للزيارة');
  const availablePhotos = sanitizeVisitPhotos(
    body.availablePhotos,
    'صورة الأصناف المتوفرة لدى المحل'
  );
  const unavailablePhotos = sanitizeVisitPhotos(
    body.unavailablePhotos,
    'صورة صنف غير متوفر أو منتج منافس'
  );

  if (sanitizedItems.length === 0 && sanitizedUnavailable.length === 0) {
    res.status(400).json({ error: 'يرجى تسجيل صنف واحد على الأقل في الزيارة' });
    return;
  }

  const totalItemsCount = sanitizedItems.reduce((sum, i) => sum + i.qty, 0);
  const totalWeightKg =
    Math.round(sanitizedItems.reduce((sum, i) => sum + i.totalWeightKg, 0) * 1000) / 1000;

  const newVisit: VisitRecord = {
    id: `vis-${Date.now()}-${crypto.randomInt(100, 999)}`,
    customerName,
    ownerName: typeof body.ownerName === 'string' ? body.ownerName.trim() : '',
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    storeType,
    province,
    managerId: current.id,
    managerName: current.name,
    date,
    timestamp: new Date().toISOString(),
    items: sanitizedItems,
    unavailableItems: sanitizedUnavailable,
    visitPhotos,
    availablePhotos,
    unavailablePhotos,
    totalWeightKg,
    totalItemsCount,
    notes: typeof body.notes === 'string' ? body.notes.trim() : '',
    createdAt: new Date().toISOString(),
  };

  store.visits = [newVisit, ...store.visits];
  persistStore(store);

  res.status(201).json({ visit: newVisit });
});

app.put('/api/visits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const visitId = String(req.params.id || '');
  const existing = store.visits.find((v) => v.id === visitId);

  if (!existing) {
    res.status(404).json({ error: 'سجل الزيارة غير موجود' });
    return;
  }

  const isOwner = current.role === 'sales_manager' && existing.managerId === current.id;
  const isSuperAdmin = current.role === 'super_admin';
  if (!isOwner && !isSuperAdmin) {
    res.status(403).json({
      error: 'تعديل الزيارة متاح حصراً لمدير مبيعات الفرع صاحب الزيارة',
    });
    return;
  }

  const body = req.body as Partial<VisitRecord>;
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : existing.customerName;
  if (!customerName) {
    res.status(400).json({ error: 'يرجى إدخال اسم المحل أو الزبون' });
    return;
  }

  const storeType = body.storeType && VALID_STORE_TYPES.includes(body.storeType as StoreType)
    ? (body.storeType as StoreType)
    : existing.storeType;

  const requestedProvince = body.province as Province;
  const province: Province =
    current.role === 'sales_manager' && current.province !== 'all'
      ? current.province
      : VALID_PROVINCES.includes(requestedProvince)
      ? requestedProvince
      : existing.province;

  const date =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : existing.date;

  const rawItems = Array.isArray(body.items) ? body.items : existing.items;
  const rawUnavailable = Array.isArray(body.unavailableItems) ? body.unavailableItems : existing.unavailableItems;

  const sanitizedItems: VisitItem[] = rawItems
    .filter(
      (item): item is VisitItem =>
        Boolean(item) &&
        typeof item.productName === 'string' &&
        item.productName.trim().length > 0 &&
        Number(item.qty) >= 0 &&
        Number(item.unitWeightKg) > 0
    )
    .map((item) => {
      const qty = Math.max(0, Math.round(Number(item.qty)));
      const unitWeightKg = Number(item.unitWeightKg);
      const totalWeightKg = Math.round(qty * unitWeightKg * 1000) / 1000;
      return {
        productId: String(item.productId || `custom-${Date.now()}`),
        productName: item.productName.trim(),
        category: typeof item.category === 'string' && item.category.trim() ? item.category.trim() : 'أصناف متنوعة',
        qty,
        unitWeightKg,
        totalWeightKg,
        unitsPerCarton: item.unitsPerCarton ? Number(item.unitsPerCarton) : undefined,
      };
    });

  const sanitizedUnavailable: UnavailableVisitItem[] = rawUnavailable
    .filter(
      (u): u is UnavailableVisitItem =>
        Boolean(u) &&
        typeof u.reason === 'string' &&
        u.reason.trim().length > 0 &&
        ((typeof u.category === 'string' && u.category.trim().length > 0) ||
          (typeof u.productName === 'string' && u.productName.trim().length > 0))
    )
    .map((u, idx) => ({
      productId: String(u.productId || `unavail-${Date.now()}-${idx}`),
      productName: typeof u.productName === 'string' ? u.productName.trim() : '',
      category:
        typeof u.category === 'string' && u.category.trim()
          ? u.category.trim()
          : 'أصناف متنوعة',
      reason: u.reason.trim(),
    }));

  const visitPhotos = body.visitPhotos ? sanitizeVisitPhotos(body.visitPhotos, 'صورة توثيقية للزيارة') : existing.visitPhotos;
  const availablePhotos = body.availablePhotos ? sanitizeVisitPhotos(body.availablePhotos, 'صورة الأصناف المتوفرة لدى المحل') : existing.availablePhotos;
  const unavailablePhotos = body.unavailablePhotos ? sanitizeVisitPhotos(body.unavailablePhotos, 'صورة صنف غير متوفر أو منتج منافس') : existing.unavailablePhotos;

  if (sanitizedItems.length === 0 && sanitizedUnavailable.length === 0) {
    res.status(400).json({ error: 'يرجى تسجيل صنف واحد على الأقل في الزيارة' });
    return;
  }

  const totalItemsCount = sanitizedItems.reduce((sum, i) => sum + i.qty, 0);
  const totalWeightKg =
    Math.round(sanitizedItems.reduce((sum, i) => sum + i.totalWeightKg, 0) * 1000) / 1000;

  existing.customerName = customerName;
  existing.ownerName = typeof body.ownerName === 'string' ? body.ownerName.trim() : existing.ownerName;
  existing.phone = typeof body.phone === 'string' ? body.phone.trim() : existing.phone;
  existing.storeType = storeType;
  existing.province = province;
  existing.date = date;
  existing.items = sanitizedItems;
  existing.unavailableItems = sanitizedUnavailable;
  existing.visitPhotos = visitPhotos;
  existing.availablePhotos = availablePhotos;
  existing.unavailablePhotos = unavailablePhotos;
  existing.totalWeightKg = totalWeightKg;
  existing.totalItemsCount = totalItemsCount;
  existing.notes = typeof body.notes === 'string' ? body.notes.trim() : existing.notes;

  persistStore(store);
  res.json({ visit: existing });
});

app.delete('/api/visits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const visitId = String(req.params.id || '');
  const visit = store.visits.find((v) => v.id === visitId);

  if (!visit) {
    res.status(404).json({ error: 'سجل الزيارة غير موجود' });
    return;
  }

  const isSuperAdmin = current.role === 'super_admin';
  const isOwner = current.role === 'sales_manager' && visit.managerId === current.id;
  if (!isSuperAdmin && !isOwner) {
    res.status(403).json({
      error: 'حذف التقرير متاح للأدمن أو لمدير مبيعات الفرع صاحب الزيارة',
    });
    return;
  }

  store.visits = store.visits.filter((v) => v.id !== visitId);
  if (visitId.startsWith('fvr-visit-')) {
    // If deleted from visits, remove from store.fieldReports as well
    for (const report of store.fieldReports) {
      report.stores = report.stores.filter((s) => `fvr-visit-${report.id}-${s.id}` !== visitId);
    }
  }
  persistStore(store);
  res.json({ deletedId: visitId });
});

app.post('/api/visits/clear', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  store.visits = [];
  persistStore(store);
  const current = req.user!;
  res.json({
    visits: scopeVisits(store.visits, current),
  });
});

// ---- Field Visit Reports CRUD ----
function buildSanitizedFieldReport(
  body: Partial<FieldVisitReport>,
  current: StoredUser,
  existing?: FieldVisitReport
): { error?: string; report?: FieldVisitReport } {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
  if (!title) {
    return { error: 'يرجى إدخال عنوان التقرير الميداني' };
  }

  const requestedProvince = body.province as Province;
  const province: Province =
    current.role === 'sales_manager' && current.province !== 'all'
      ? (current.province as Province)
      : VALID_PROVINCES.includes(requestedProvince)
      ? requestedProvince
      : existing?.province || 'تكريت';

  const routeName =
    typeof body.routeName === 'string' ? body.routeName.trim().slice(0, 160) : '';
  const date =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : existing?.date || new Date().toISOString().split('T')[0];

  const authorName =
    typeof body.authorName === 'string' && body.authorName.trim()
      ? body.authorName.trim().slice(0, 100)
      : existing?.authorName || current.name;

  const defaultVisitDate =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : existing?.date || new Date().toISOString().split('T')[0];

  const rawStores = Array.isArray(body.stores) ? body.stores : [];
  const stores: FieldVisitStoreColumn[] = rawStores
    .filter(
      (s): s is FieldVisitStoreColumn =>
        Boolean(s) && typeof s.storeName === 'string' && s.storeName.trim().length > 0
    )
    .slice(0, 30)
    .map((s, idx) => {
      const storeVisitDate =
        typeof s.visitDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.visitDate)
          ? s.visitDate
          : defaultVisitDate;
      const storeType: StoreType = VALID_STORE_TYPES.includes(s.storeType as StoreType)
        ? (s.storeType as StoreType)
        : 'مفرد';

      const rawStoreItems = Array.isArray(s.availableItems) ? s.availableItems : [];
      const availableItems: VisitItem[] = rawStoreItems
        .filter(
          (item): item is VisitItem =>
            Boolean(item) &&
            typeof item.productName === 'string' &&
            item.productName.trim().length > 0 &&
            Number(item.qty) >= 0 &&
            Number(item.unitWeightKg) > 0
        )
        .map((item, iIdx) => {
          const qty = Math.max(0, Math.round(Number(item.qty)));
          const unitWeightKg = Number(item.unitWeightKg);
          const totalWeightKg = Math.round(qty * unitWeightKg * 1000) / 1000;
          return {
            productId: String(item.productId || `fvr-item-${Date.now()}-${iIdx}`),
            productName: item.productName.trim().slice(0, 120),
            category:
              typeof item.category === 'string' && item.category.trim()
                ? item.category.trim().slice(0, 80)
                : 'أصناف متنوعة',
            qty,
            unitWeightKg,
            totalWeightKg,
            unitsPerCarton: item.unitsPerCarton ? Number(item.unitsPerCarton) : undefined,
          };
        });

      const rawStoreUnavailable = Array.isArray(s.unavailableItems) ? s.unavailableItems : [];
      const unavailableItems: UnavailableVisitItem[] = rawStoreUnavailable
        .filter(
          (u): u is UnavailableVisitItem =>
            Boolean(u) && typeof u.reason === 'string' && u.reason.trim().length > 0
        )
        .map((u, uIdx) => ({
          productId: String(u.productId || `fvr-unavail-${Date.now()}-${uIdx}`),
          productName:
            typeof u.productName === 'string' ? u.productName.trim().slice(0, 120) : '',
          category:
            typeof u.category === 'string' && u.category.trim()
              ? u.category.trim().slice(0, 80)
              : 'أصناف غير متوفرة',
          reason: u.reason.trim().slice(0, 240),
        }));

      const rawStorePhotos = Array.isArray(s.photos) ? s.photos : [];
      const storePhotos: FieldVisitPhoto[] = [];
      for (let pIdx = 0; pIdx < Math.min(rawStorePhotos.length, 5); pIdx += 1) {
        const sp = rawStorePhotos[pIdx];
        if (!sp) continue;
        const safeUrl = sanitizePhotoUrl(sp.dataUrl);
        if (!safeUrl) continue;
        storePhotos.push({
          id:
            typeof sp.id === 'string' && sp.id.trim()
              ? sp.id.trim().slice(0, 60)
              : `sph-${Date.now()}-${pIdx + 1}`,
          dataUrl: safeUrl,
          caption: typeof sp.caption === 'string' ? sp.caption.trim().slice(0, 120) : '',
        });
      }

      return {
        id:
          typeof s.id === 'string' && s.id.trim()
            ? s.id.trim().slice(0, 60)
            : `st-${Date.now()}-${idx + 1}`,
        storeName: s.storeName.trim().slice(0, 100),
        note: typeof s.note === 'string' ? s.note.trim().slice(0, 300) : '',
        hasOrderOrInvoice: Boolean(s.hasOrderOrInvoice),
        isReactivated: Boolean(s.isReactivated),
        hasReturnsOrCompetition: Boolean(s.hasReturnsOrCompetition),
        visitDate: storeVisitDate,
        storeType,
        ownerName: typeof s.ownerName === 'string' ? s.ownerName.trim().slice(0, 100) : '',
        phone: typeof s.phone === 'string' ? s.phone.trim().slice(0, 40) : '',
        activities: Array.isArray(s.activities) ? sanitizeNarrativeList(s.activities) : [],
        threats: Array.isArray(s.threats) ? sanitizeNarrativeList(s.threats) : [],
        recommendations: Array.isArray(s.recommendations)
          ? sanitizeNarrativeList(s.recommendations)
          : [],
        availableItems,
        unavailableItems,
        photos: storePhotos,
      };
    });

  const rawRows = Array.isArray(body.matrixRows) ? body.matrixRows : [];
  const sanitizedRows: FieldVisitMatrixRow[] = rawRows
    .filter(
      (r): r is FieldVisitMatrixRow =>
        Boolean(r) && typeof r.productName === 'string' && r.productName.trim().length > 0
    )
    .slice(0, 80)
    .map((r, idx) => ({
      id:
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim().slice(0, 60)
          : `row-${Date.now()}-${idx + 1}`,
      productName: r.productName.trim().slice(0, 100),
      category:
        typeof r.category === 'string' && r.category.trim()
          ? r.category.trim().slice(0, 80)
          : r.productName.trim().slice(0, 80),
    }));

  const matrixRows: FieldVisitMatrixRow[] =
    sanitizedRows.length > 0
      ? sanitizedRows
      : DEFAULT_CATEGORIES.map((category, idx) => ({
          id: `row-cat-${idx + 1}`,
          productName: category,
          category,
        }));

  const validRowIds = new Set(matrixRows.map((r) => r.id));
  const validStoreIds = new Set(stores.map((s) => s.id));
  const rawCells =
    body.matrixCells && typeof body.matrixCells === 'object' ? body.matrixCells : {};
  const matrixCells: Record<string, MatrixCellStatus> = {};
  for (const [key, val] of Object.entries(rawCells)) {
    const parts = key.split('__');
    if (parts.length !== 2) continue;
    const [rowId, storeId] = parts;
    if (
      validRowIds.has(rowId) &&
      validStoreIds.has(storeId) &&
      VALID_CELL_STATUSES.includes(val as MatrixCellStatus)
    ) {
      matrixCells[key] = val as MatrixCellStatus;
    }
  }

  const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
  const photos: FieldVisitPhoto[] = [];
  for (let i = 0; i < Math.min(rawPhotos.length, 16); i += 1) {
    const p = rawPhotos[i];
    if (!p) continue;
    const safeUrl = sanitizePhotoUrl(p.dataUrl);
    if (!safeUrl) continue;
    photos.push({
      id:
        typeof p.id === 'string' && p.id.trim()
          ? p.id.trim().slice(0, 60)
          : `ph-${Date.now()}-${i + 1}`,
      dataUrl: safeUrl,
      caption: typeof p.caption === 'string' ? p.caption.trim().slice(0, 160) : '',
    });
  }

  const useAutoStoreCount = body.useAutoStoreCount !== false;
  const reportedStoreCount = useAutoStoreCount
    ? stores.length
    : Math.max(0, Math.round(Number(body.reportedStoreCount) || 0));

  const nowIso = new Date().toISOString();
  return {
    report: {
      id: existing ? existing.id : `fvr-${Date.now()}-${crypto.randomInt(100, 999)}`,
      title,
      province,
      routeName,
      date,
      authorId: existing ? existing.authorId : current.id,
      authorName,
      reportedStoreCount,
      useAutoStoreCount,
      activities: sanitizeNarrativeList(body.activities),
      threats: sanitizeNarrativeList(body.threats),
      recommendations: sanitizeNarrativeList(body.recommendations),
      stores,
      matrixRows,
      matrixCells,
      photos,
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    },
  };
}
app.post('/api/field-reports', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const result = buildSanitizedFieldReport(req.body as Partial<FieldVisitReport>, current);
  if (result.error || !result.report) {
    res.status(400).json({ error: result.error || 'بيانات التقرير الميداني غير صالحة' });
    return;
  }

  store.fieldReports = [result.report, ...store.fieldReports];
  syncFieldReportVisits(result.report, current);
  persistStore(store);
  res.status(201).json({ report: result.report });
});

app.put('/api/field-reports/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const reportId = String(req.params.id || '');
  const idx = store.fieldReports.findIndex((r) => r.id === reportId);
  if (idx === -1) {
    res.status(404).json({ error: 'التقرير الميداني غير موجود' });
    return;
  }

  const existing = store.fieldReports[idx];
  if (!canEditFieldReport(existing, current)) {
    res.status(403).json({ error: 'لا تملك صلاحية تعديل هذا التقرير الميداني' });
    return;
  }

  const result = buildSanitizedFieldReport(req.body as Partial<FieldVisitReport>, current, existing);
  if (result.error || !result.report) {
    res.status(400).json({ error: result.error || 'بيانات التقرير الميداني غير صالحة' });
    return;
  }

  store.fieldReports[idx] = result.report;
  syncFieldReportVisits(result.report, current);
  persistStore(store);
  res.json({ report: result.report });
});

app.delete('/api/field-reports/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const reportId = String(req.params.id || '');
  const existing = store.fieldReports.find((r) => r.id === reportId);
  if (!existing) {
    res.status(404).json({ error: 'التقرير الميداني غير موجود' });
    return;
  }
  if (!canDeleteFieldReportServer(existing, current)) {
    res.status(403).json({ error: 'لا تملك صلاحية حذف هذا التقرير الميداني' });
    return;
  }

  store.fieldReports = store.fieldReports.filter((r) => r.id !== reportId);
  store.visits = store.visits.filter((v) => !v.id.startsWith(`fvr-visit-${reportId}-`));
  persistStore(store);
  res.json({ deletedId: reportId });
});

// ---- Users CRUD (Super Admin Only) ----
app.post('/api/users', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const body = req.body as {
    name?: string;
    username?: string;
    password?: string;
    email?: string;
    phone?: string;
    role?: UserRole;
    province?: Province | 'all';
    teamOrRoute?: string;
  };

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  const role = body.role as UserRole;

  if (!name) {
    res.status(400).json({ error: 'يرجى إدخال الاسم الكامل' });
    return;
  }
  if (!isUsernameFormatValid(username)) {
    res.status(400).json({
      error: 'اسم المستخدم يجب أن يحتوي على أحرف إنكليزية أو أرقام (3 أحرف على الأقل بدون مسافات)',
    });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل' });
    return;
  }
  if (!VALID_ROLES.includes(role)) {
    res.status(400).json({ error: 'الدور الوظيفي غير صالح' });
    return;
  }
  if (store.users.some((u) => u.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'اسم المستخدم مستخدم مسبقاً، يرجى اختيار اسم آخر' });
    return;
  }

  const province: Province | 'all' =
    role === 'super_admin' || role === 'sda_manager'
      ? 'all'
      : VALID_PROVINCES.includes(body.province as Province)
      ? (body.province as Province)
      : 'تكريت';

  const { salt, hash } = hashPassword(password);
  const newUser: StoredUser = {
    id: `user-${Date.now()}`,
    name,
    username,
    email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : `${username}@sda-sales.iq`,
    phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : '07800000000',
    role,
    province,
    teamOrRoute: typeof body.teamOrRoute === 'string' ? body.teamOrRoute.trim() : '',
    active: true,
    passwordSalt: salt,
    passwordHash: hash,
    plainPassword: password,
  };

  store.users = [newUser, ...store.users];
  persistStore(store);
  res.status(201).json({ user: sanitizeUser(newUser) });
});

app.put('/api/users/:id', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const userId = String(req.params.id || '');
  const existing = store.users.find((u) => u.id === userId);
  if (!existing) {
    res.status(404).json({ error: 'الحساب غير موجود' });
    return;
  }

  const body = req.body as {
    name?: string;
    username?: string;
    password?: string;
    email?: string;
    phone?: string;
    role?: UserRole;
    province?: Province | 'all';
    teamOrRoute?: string;
    active?: boolean;
  };

  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
  const username =
    typeof body.username === 'string' && body.username.trim()
      ? body.username.trim().toLowerCase()
      : existing.username;

  if (!isUsernameFormatValid(username)) {
    res.status(400).json({
      error: 'اسم المستخدم يجب أن يحتوي على أحرف إنكليزية أو أرقام (3 أحرف على الأقل بدون مسافات)',
    });
    return;
  }

  if (store.users.some((u) => u.id !== userId && u.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'اسم المستخدم مستخدم لحساب آخر' });
    return;
  }

  const nextRole: UserRole =
    body.role && VALID_ROLES.includes(body.role) ? body.role : existing.role;

  // Prevent demoting the active super admin himself accidentally
  if (existing.id === req.user!.id && nextRole !== 'super_admin') {
    res.status(400).json({ error: 'لا يمكن تغيير دور حساب مدير التطبيق الحالي' });
    return;
  }

  const nextProvince: Province | 'all' =
    nextRole === 'super_admin' || nextRole === 'sda_manager'
      ? 'all'
      : VALID_PROVINCES.includes(body.province as Province)
      ? (body.province as Province)
      : existing.province === 'all'
      ? 'تكريت'
      : existing.province;

  if (typeof body.password === 'string' && body.password.trim().length > 0) {
    const pwd = body.password.trim();
    if (pwd.length < 6) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل' });
      return;
    }
    const { salt, hash } = hashPassword(pwd);
    existing.passwordSalt = salt;
    existing.passwordHash = hash;
    existing.plainPassword = pwd;
  }

  existing.name = name;
  existing.username = username;
  existing.email = typeof body.email === 'string' ? body.email.trim() : existing.email;
  existing.phone = typeof body.phone === 'string' ? body.phone.trim() : existing.phone;
  existing.role = nextRole;
  existing.province = nextProvince;
  existing.teamOrRoute =
    typeof body.teamOrRoute === 'string' ? body.teamOrRoute.trim() : existing.teamOrRoute;
  if (typeof body.active === 'boolean' && existing.id !== req.user!.id) {
    existing.active = body.active;
  }

  persistStore(store);
  res.json({ user: sanitizeUser(existing) });
});

app.delete('/api/users/:id', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const userId = String(req.params.id || '');
  const target = store.users.find((u) => u.id === userId);
  if (!target) {
    res.status(404).json({ error: 'الحساب غير موجود' });
    return;
  }
  if (target.role === 'super_admin' || target.id === req.user!.id) {
    res.status(400).json({ error: 'لا يمكن حذف حساب مدير التطبيق' });
    return;
  }

  store.users = store.users.filter((u) => u.id !== userId);
  persistStore(store);
  res.json({ deletedId: userId });
});

// ---- Products & Categories CRUD ----
app.post('/api/categories', requireAuth, (req: AuthRequest, res: Response) => {
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  if (!category) {
    res.status(400).json({ error: 'يرجى إدخال اسم الصنف' });
    return;
  }
  if (!store.categories.includes(category)) {
    store.categories = [...store.categories, category];
    persistStore(store);
  }
  res.json({ categories: store.categories });
});

app.post('/api/products', requireAuth, (req: AuthRequest, res: Response) => {
  const current = req.user!;
  const body = req.body as Partial<Product>;

  if (current.role !== 'super_admin' && !body.isCustom) {
    res.status(403).json({ error: 'إضافة منتجات الكتالوج مخصصة لمدير التطبيق فقط' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'أصناف متنوعة';
  const unitWeightKg = Number(body.unitWeightKg) || 0.1;
  const unitWeightInput = Number(body.unitWeightInput) || 100;
  const weightUnit = body.weightUnit === 'kg' ? 'kg' : 'g';

  if (!name) {
    res.status(400).json({ error: 'يرجى إدخال اسم المنتج' });
    return;
  }

  const newProd: Product = {
    id: `prod-${Date.now()}-${crypto.randomInt(10, 99)}`,
    name,
    category,
    unitWeightKg,
    unitWeightInput,
    weightUnit,
    code: typeof body.code === 'string' && body.code.trim() ? body.code.trim() : undefined,
    unitsPerCarton: body.unitsPerCarton ? Number(body.unitsPerCarton) : 24,
    isCustom: Boolean(body.isCustom),
    createdAt: new Date().toISOString().split('T')[0],
  };

  store.products = [newProd, ...store.products];
  if (!store.categories.includes(category)) {
    store.categories = [...store.categories, category];
  }
  persistStore(store);
  res.status(201).json({ product: newProd, categories: store.categories });
});

app.put('/api/products/:id', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const prodId = String(req.params.id || '');
  const idx = store.products.findIndex((p) => p.id === prodId);
  if (idx === -1) {
    res.status(404).json({ error: 'المنتج غير موجود' });
    return;
  }

  const body = req.body as Partial<Product>;
  const existing = store.products[idx];
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim()
      : existing.category;

  const updated: Product = {
    ...existing,
    name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
    category,
    unitWeightKg: Number(body.unitWeightKg) || existing.unitWeightKg,
    unitWeightInput: Number(body.unitWeightInput) || existing.unitWeightInput,
    weightUnit: body.weightUnit === 'kg' ? 'kg' : body.weightUnit === 'g' ? 'g' : existing.weightUnit,
    code: typeof body.code === 'string' ? body.code.trim() || undefined : existing.code,
    unitsPerCarton: body.unitsPerCarton ? Number(body.unitsPerCarton) : existing.unitsPerCarton,
  };

  store.products[idx] = updated;
  if (!store.categories.includes(category)) {
    store.categories = [...store.categories, category];
  }
  persistStore(store);
  res.json({ product: updated, categories: store.categories });
});

app.delete('/api/products/:id', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const prodId = String(req.params.id || '');
  store.products = store.products.filter((p) => p.id !== prodId);
  persistStore(store);
  res.json({ deletedId: prodId });
});

app.post('/api/products/import', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  const rawList = Array.isArray(req.body?.products) ? (req.body.products as Product[]) : [];
  if (rawList.length === 0) {
    res.status(400).json({ error: 'لا توجد منتجات للاستيراد' });
    return;
  }

  const existingKeys = new Set(store.products.map((p) => p.code || p.name));
  const filteredNew = rawList
    .filter((p) => p && typeof p.name === 'string' && p.name.trim() && !existingKeys.has(p.code || p.name))
    .map((p, i) => ({
      id: p.id || `prod-imp-${Date.now()}-${i}`,
      name: p.name.trim(),
      category: (p.category || 'أصناف متنوعة').trim(),
      code: p.code ? String(p.code).trim() : undefined,
      unitsPerCarton: Number(p.unitsPerCarton) || 24,
      unitWeightKg: Number(p.unitWeightKg) || 0.1,
      unitWeightInput: Number(p.unitWeightInput) || 100,
      weightUnit: p.weightUnit === 'kg' ? ('kg' as const) : ('g' as const),
      createdAt: p.createdAt || new Date().toISOString().split('T')[0],
    }));

  store.products = [...filteredNew, ...store.products];
  const mergedCats = new Set([...store.categories, ...filteredNew.map((p) => p.category)]);
  store.categories = Array.from(mergedCats);
  persistStore(store);

  res.json({
    products: store.products,
    categories: store.categories,
    importedCount: filteredNew.length,
  });
});

app.post('/api/reset', requireAuth, requireSuperAdmin, (req: AuthRequest, res: Response) => {
  store.categories = [...DEFAULT_CATEGORIES];
  store.products = INITIAL_PRODUCTS.map((p) => ({ ...p }));
  store.visits = INITIAL_VISITS.map((v) => ({ ...v }));
  store.fieldReports = INITIAL_FIELD_REPORTS.map(cloneFieldReport);
  persistStore(store);

  const current = req.user!;
  res.json({
    users: scopeUsers(store.users, current),
    categories: store.categories,
    products: store.products,
    visits: scopeVisits(store.visits, current),
    fieldReports: scopeFieldReports(store.fieldReports, current),
  });
});

// Health check endpoint for Cloud Run container startup probe
app.get('/healthz', (_req, res) => {
  res.status(200).send('OK');
});

// ---- Vite Dev Middleware / Production Static ----
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Keep Vite's style/client helpers intact while providing a silent no-op HMR transport when HMR is disabled
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest(req.originalUrl || '/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
          'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
        );
        res.status(200).type('application/javascript').send(safeCode);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        etag: true,
      })
    );
    app.use(
      express.static(distDir, {
        etag: true,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (/\.(js|css|woff2|png|jpe?g|webp|svg)$/i.test(base)) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SDA Field Sales Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
