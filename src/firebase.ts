import { getApps, initializeApp } from 'firebase/app';
import { getAuth, inMemoryPersistence, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
export {
  isValidUsernameFormat,
  normalizeUsernameHandle,
  resolveLoginIdentifier,
  toAuthEmail,
} from './utils/authLogic';

export const firebaseConfig = {
  apiKey: 'AIzaSyCXq4C0ltyUQaEI608S64WGlWKG7EfMRPI',
  authDomain: 'salesda-6a546.firebaseapp.com',
  projectId: 'salesda-6a546',
  storageBucket: 'salesda-6a546.firebasestorage.app',
  messagingSenderId: '896068919322',
  appId: '1:896068919322:web:bde3211fb2a9fd5a6731a3',
  measurementId: 'G-7XGZGEZQLP',
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

const app = initializeApp(firebaseConfig);
export const FIREBASE_DATABASE_ID =
  import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
  'ai-studio-sda-92587d5c-7b6b-42f8-8afc-6fbccd483d28';
export const db =
  FIREBASE_DATABASE_ID === '(default)'
    ? getFirestore(app)
    : getFirestore(app, FIREBASE_DATABASE_ID);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Secondary auth instance isolated in memory so Admin creating/updating manager passwords
// never interrupts the Admin's active Firebase session.
const secondaryApp =
  getApps().find((existing) => existing.name === 'secondaryAuth') ||
  initializeApp(firebaseConfig, 'secondaryAuth');
export const secondaryAuth = getAuth(secondaryApp);
void setPersistence(secondaryAuth, inMemoryPersistence);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const FIREBASE_PROVIDERS_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;
export const FIRESTORE_CONSOLE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/rules`;

export interface FirestoreConnectionStatus {
  ok: boolean;
  authInitialized?: boolean;
  missingDatabase?: boolean;
  permissionDenied?: boolean;
  offline?: boolean;
}

export async function testConnection(): Promise<FirestoreConnectionStatus> {
  try {
    const snap = await getDocFromServer(doc(db, 'appMeta', 'auth'));
    return { ok: true, authInitialized: snap.exists() };
  } catch (error: any) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '');
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      return { ok: false, permissionDenied: true };
    }
    if (
      (msg.includes('not found') && msg.includes('Database')) ||
      msg.includes('does not exist')
    ) {
      return { ok: false, missingDatabase: true };
    }
    if (msg.includes('the client is offline') || code === 'unavailable') {
      return { ok: false, offline: true };
    }
    return { ok: false };
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function toSafeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}
