import type {
  FieldVisitReport,
  Province,
  StoreType,
  UnavailableVisitItem,
  VisitItem,
  VisitPhoto,
} from '../types';

export const FIELD_REPORT_DRAFT_KEY = 'sda_field_report_active_draft_v2';
export const SINGLE_VISIT_DRAFT_KEY = 'sda_single_visit_active_draft_v2';

export interface SavedFieldReportDraftState {
  draft: Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'>;
  selectedReportId: string | null;
  activeStoreId: string;
  lastSavedTimestamp: number;
  userId?: string;
}

export interface SavedSingleVisitDraftState {
  customerName: string;
  ownerName: string;
  phone: string;
  storeType: StoreType;
  province: Province;
  date: string;
  notes: string;
  items: VisitItem[];
  unavailableItems: UnavailableVisitItem[];
  availablePhotos?: VisitPhoto[];
  unavailablePhotos?: VisitPhoto[];
  visitPhotos?: VisitPhoto[];
  lastSavedTimestamp: number;
  userId?: string;
}

export function isLocalStorageAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const testKey = '__sda_test_storage__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function saveFieldReportDraft(state: SavedFieldReportDraftState): boolean {
  if (!isLocalStorageAvailable()) return false;
  try {
    const serialized = JSON.stringify({
      ...state,
      lastSavedTimestamp: Date.now(),
    });
    window.localStorage.setItem(FIELD_REPORT_DRAFT_KEY, serialized);
    return true;
  } catch (err) {
    console.warn('Failed to auto-save field report draft to localStorage:', err);
    return false;
  }
}

export function loadFieldReportDraft(currentUserId?: string): SavedFieldReportDraftState | null {
  if (!isLocalStorageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(FIELD_REPORT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedFieldReportDraftState;
    if (!parsed || !parsed.draft || !Array.isArray(parsed.draft.stores)) {
      return null;
    }
    // Check if draft belongs to the same user (if user ID is provided and saved)
    if (currentUserId && parsed.userId && parsed.userId !== currentUserId) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn('Failed to parse field report draft from localStorage:', err);
    return null;
  }
}

export function clearFieldReportDraft(): void {
  if (!isLocalStorageAvailable()) return;
  try {
    window.localStorage.removeItem(FIELD_REPORT_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function saveSingleVisitDraft(state: SavedSingleVisitDraftState): boolean {
  if (!isLocalStorageAvailable()) return false;
  try {
    const serialized = JSON.stringify({
      ...state,
      lastSavedTimestamp: Date.now(),
    });
    window.localStorage.setItem(SINGLE_VISIT_DRAFT_KEY, serialized);
    return true;
  } catch (err) {
    console.warn('Failed to auto-save single visit draft to localStorage:', err);
    return false;
  }
}

export function loadSingleVisitDraft(currentUserId?: string): SavedSingleVisitDraftState | null {
  if (!isLocalStorageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(SINGLE_VISIT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSingleVisitDraftState;
    if (!parsed || typeof parsed.customerName !== 'string') {
      return null;
    }
    if (currentUserId && parsed.userId && parsed.userId !== currentUserId) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn('Failed to parse single visit draft from localStorage:', err);
    return null;
  }
}

export function clearSingleVisitDraft(): void {
  if (!isLocalStorageAvailable()) return;
  try {
    window.localStorage.removeItem(SINGLE_VISIT_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function formatAutoSaveTime(timestamp: number): string {
  if (!timestamp) return 'محفوظ تلقائياً';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 5) return 'محفوظ الآن';
  if (diffSec < 60) return `محفوظ منذ ${diffSec} ثانية`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `محفوظ منذ ${diffMin} دقيقة`;
  const d = new Date(timestamp);
  return `محفوظ الساعة ${d.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}`;
}
