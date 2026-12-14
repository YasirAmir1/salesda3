export type ResolvedLoginIdentifier =
  | { kind: 'handle'; handle: string }
  | { kind: 'handle_email'; email: string; handle: string; isVersionedAuthEmail: boolean }
  | { kind: 'email'; email: string; fallbackHandle?: string }
  | { kind: 'invalid' };

const INTERNAL_AUTH_DOMAINS = new Set(['sda-auth.local', 'sda.local', 'sda-sales.iq']);

export function normalizeUsernameHandle(raw: string): string {
  return (raw || '').trim().toLowerCase();
}

export function isValidUsernameFormat(username: string): boolean {
  const clean = normalizeUsernameHandle(username);
  return clean.length >= 3 && clean.length <= 60 && /^[a-z0-9._-]+$/.test(clean);
}

export function toAuthEmail(username: string, version = 1): string {
  const clean = normalizeUsernameHandle(username).replace(/[^a-z0-9._-]/g, '');
  return `${clean}.v${Math.max(1, Math.floor(version))}@sda-auth.local`;
}

export function resolveLoginIdentifier(rawIdentifier: string): ResolvedLoginIdentifier {
  const clean = normalizeUsernameHandle(rawIdentifier);
  if (!clean) {
    return { kind: 'invalid' };
  }

  if (!clean.includes('@')) {
    return isValidUsernameFormat(clean)
      ? { kind: 'handle', handle: clean }
      : { kind: 'invalid' };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { kind: 'invalid' };
  }

  const atIndex = clean.indexOf('@');
  const localPart = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);

  if (INTERNAL_AUTH_DOMAINS.has(domain)) {
    const baseHandle = localPart.replace(/\.v\d+$/, '');
    if (isValidUsernameFormat(baseHandle)) {
      return {
        kind: 'handle_email',
        email: clean,
        handle: baseHandle,
        isVersionedAuthEmail: domain === 'sda-auth.local' && /\.v\d+$/.test(localPart),
      };
    }
  }

  return {
    kind: 'email',
    email: clean,
    fallbackHandle: clean === 'yasiramirit@gmail.com' ? 'yasser.amer' : undefined,
  };
}

export function isUserPasswordVisible(
  userId: string,
  visibleMap: Record<string, boolean>,
  globalShow: boolean
): boolean {
  if (visibleMap[userId] !== undefined) {
    return visibleMap[userId];
  }
  return globalShow;
}

export function toggleUserPasswordState(
  userId: string,
  visibleMap: Record<string, boolean>,
  globalShow: boolean
): Record<string, boolean> {
  const current = isUserPasswordVisible(userId, visibleMap, globalShow);
  return {
    ...visibleMap,
    [userId]: !current,
  };
}

export function formatUserMutationError(err: unknown): string {
  const code = String((err as { code?: unknown })?.code || '');
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/weak-password') {
    return 'كلمة المرور ضعيفة جداً (يجب أن لا تقل عن 6 أحرف).';
  }
  if (code === 'auth/requires-recent-login') {
    return 'لتغيير كلمة مرور حسابك الشخصي يرجى تسجيل الخروج والدخول مجدداً ثم التعديل فوراً.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'ميزة Email/Password غير مفعلة بعد في إعدادات Firebase Authentication.';
  }
  if (code === 'auth/network-request-failed' || code === 'unavailable') {
    return 'تعذر الاتصال بالخادم، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تم إيقاف الطلبات مؤقتاً لكثرة المحاولات، يرجى الانتظار قليلاً ثم المحاولة.';
  }
  if (code === 'permission-denied' || rawMessage.includes('Missing or insufficient permissions')) {
    return 'رفضت قاعدة البيانات تعديل الحساب (صلاحيات غير كافية أو قواعد الحماية تحتاج تحديثاً).';
  }
  if (code === 'not-found') {
    return 'لم يتم العثور على سجل الحساب المطلوب تحديثه في قاعدة البيانات.';
  }

  return 'حدث خطأ أثناء حفظ بيانات الحساب وكلمة المرور. يرجى المحاولة مرة أخرى.';
}

export function resolveDisplayedPassword(
  cloudPassword: unknown,
  username: string,
  localHints: Record<string, string>
): string {
  const cleanCloud = typeof cloudPassword === 'string' ? cloudPassword.trim() : '';
  if (cleanCloud) {
    return cleanCloud;
  }
  const cleanUser = normalizeUsernameHandle(username);
  const hint = cleanUser ? localHints[cleanUser]?.trim() : '';
  return hint || '123456';
}

export function buildFirestoreUserPayload<T extends Record<string, unknown>>(
  payload: T,
  includePasswordField: boolean
): Record<string, unknown> {
  if (includePasswordField) {
    return { ...payload };
  }
  const copy: Record<string, unknown> = { ...payload };
  delete copy.password;
  return copy;
}

export interface BulkPasswordDraftItem {
  userId: string;
  name: string;
  username: string;
  password: string;
}

export interface BulkPasswordValidationResult {
  valid: BulkPasswordDraftItem[];
  errors: Record<string, string>;
}

export function prepareBulkPasswordUpdates(
  drafts: Record<string, string>,
  users: Array<{ id: string; name: string; username: string }>
): BulkPasswordValidationResult {
  const valid: BulkPasswordDraftItem[] = [];
  const errors: Record<string, string> = {};

  for (const u of users) {
    const raw = (drafts[u.id] || '').trim();
    if (!raw) continue;
    if (raw.length < 6) {
      errors[u.id] = 'يجب أن لا تقل كلمة المرور عن 6 أحرف أو أرقام';
      continue;
    }
    if (raw.length > 100) {
      errors[u.id] = 'يجب أن لا تتجاوز كلمة المرور 100 حرف';
      continue;
    }
    valid.push({
      userId: u.id,
      name: u.name,
      username: normalizeUsernameHandle(u.username),
      password: raw,
    });
  }

  return { valid, errors };
}
