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

