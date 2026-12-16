import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Pencil,
  Plus,
  Printer,
  Save,
  Store,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  FieldVisitMatrixRow,
  FieldVisitPhoto,
  FieldVisitReport,
  FieldVisitStoreColumn,
  MatrixCellStatus,
  Province,
  StoreType,
} from '../types';
import {
  buildAllToursManagerReports,
  canDeleteFieldReport,
  createDefaultMatrixRows,
  createEmptyStoreColumn,
  cycleMatrixCellStatus,
  extractManagerFilterOptions,
  filterReportsBySelectedStores,
  formatFieldReportBadgeTitle,
  getFieldReportManagerKey,
  getMatrixCellKey,
  getTourStoreCompositeKey,
} from '../utils/fieldVisitLogic';
import { formatNumber, getTodayLocalYYYYMMDD } from '../utils/formatters';
import { resizeImageFileToDataUrl } from '../utils/imageResize';
import {
  clearFieldReportDraft,
  formatAutoSaveTime,
  loadFieldReportDraft,
  saveFieldReportDraft,
} from '../utils/autoSaveStorage';
import { FieldVisitStoreEditor } from './FieldVisitStoreEditor';
import { PrintableFieldVisitReport } from './PrintableFieldVisitReport';

function createEmptyReportDraft(
  province: Province,
  authorName: string,
  reportNumber = 1
): Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'> {
  const today = getTodayLocalYYYYMMDD();
  return {
    title: formatFieldReportBadgeTitle(reportNumber, province, today),
    province,
    routeName: '',
    date: today,
    authorName,
    reportedStoreCount: 0,
    useAutoStoreCount: true,
    activities: [],
    threats: [],
    recommendations: [],
    stores: [],
    matrixRows: createDefaultMatrixRows(),
    matrixCells: {},
    photos: [],
  };
}

export const FieldVisitReportPage: React.FC = () => {
  const {
    currentUser,
    categories,
    products,
    addProduct,
    addCategory,
    scopedVisits,
    scopedFieldReports,
    saveFieldReport,
    deleteFieldReport,
  } = useApp();

  const defaultProvince: Province =
    currentUser?.role === 'sales_manager' && currentUser.province !== 'all'
      ? (currentUser.province as Province)
      : 'تكريت';

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [draft, setDraft] = useState<
    Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'>
  >(() =>
    createEmptyReportDraft(defaultProvince, currentUser?.name || 'مدير المبيعات')
  );

  // Inputs for adding a new store to the report
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreType, setNewStoreType] = useState<StoreType>('مفرد');
  const [newStoreVisitDate, setNewStoreVisitDate] = useState('');
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [isStoreBoxOpen, setIsStoreBoxOpen] = useState<boolean>(true);
  const [isEditingStore, setIsEditingStore] = useState<boolean>(false);
  const [showAddStoreForm, setShowAddStoreForm] = useState<boolean>(false);
  const [confirmDeleteStore, setConfirmDeleteStore] =
    useState<FieldVisitStoreColumn | null>(null);

  // UI feedback & modals
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isSelectStoresModalOpen, setIsSelectStoresModalOpen] = useState(false);
  const [selectedStoreKeys, setSelectedStoreKeys] = useState<Set<string>>(() => new Set());
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<'all' | 'current' | 'all_tours'>('all');
  const [allToursManagerFilter, setAllToursManagerFilter] = useState<string>('__all__');
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>(
    'portrait'
  );
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [confirmDeleteReport, setConfirmDeleteReport] =
    useState<FieldVisitReport | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedManagerKey, setSelectedManagerKey] = useState<string>('__all__');
  const [autoSavedTimestamp, setAutoSavedTimestamp] = useState<number | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [isRestoredFromAutoSave, setIsRestoredFromAutoSave] = useState(false);

  const previewCaptureRef = useRef<HTMLDivElement | null>(null);
  const addStoreBoxRef = useRef<HTMLDivElement | null>(null);
  const newStoreNameInputRef = useRef<HTMLInputElement | null>(null);
  const hasAutoLoadedInitialRef = useRef(false);

  const cloneReportToDraft = (
    source: FieldVisitReport
  ): Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'> => ({
    title: source.title,
    province: source.province,
    routeName: source.routeName,
    date: source.date,
    authorName: source.authorName,
    reportedStoreCount: source.reportedStoreCount,
    useAutoStoreCount: source.useAutoStoreCount,
    activities: [...source.activities],
    threats: [...source.threats],
    recommendations: [...source.recommendations],
    stores: source.stores.map((s) => ({
      ...s,
      visitDate: s.visitDate || source.date,
      storeType: s.storeType || 'مفرد',
      ownerName: s.ownerName || '',
      phone: s.phone || '',
      activities: Array.isArray(s.activities)
        ? [...s.activities]
        : [...(source.activities || [])],
      threats: Array.isArray(s.threats)
        ? [...s.threats]
        : [...(source.threats || [])],
      recommendations: Array.isArray(s.recommendations)
        ? [...s.recommendations]
        : [...(source.recommendations || [])],
      availableItems: Array.isArray(s.availableItems)
        ? s.availableItems.map((item) => ({ ...item }))
        : [],
      unavailableItems: Array.isArray(s.unavailableItems)
        ? s.unavailableItems.map((item) => ({ ...item }))
        : [],
      photos: Array.isArray(s.photos) ? s.photos.map((p) => ({ ...p })) : [],
    })),
    matrixRows: source.matrixRows.map((r) => ({ ...r })),
    matrixCells: { ...source.matrixCells },
    photos: source.photos.map((p) => ({ ...p })),
  });

  // 1. Restore auto-saved draft from localStorage on initial load if available
  useEffect(() => {
    if (hasAutoLoadedInitialRef.current) return;
    hasAutoLoadedInitialRef.current = true;

    // Check if user has an in-progress local draft saved
    const saved = loadFieldReportDraft(currentUser?.id);
    if (saved && saved.draft && Array.isArray(saved.draft.stores)) {
      setDraft(saved.draft);
      setSelectedReportId(saved.selectedReportId);
      if (saved.activeStoreId && saved.draft.stores.some((s) => s.id === saved.activeStoreId)) {
        setActiveStoreId(saved.activeStoreId);
      } else if (saved.draft.stores.length > 0) {
        setActiveStoreId(saved.draft.stores[0].id);
      }
      setAutoSavedTimestamp(saved.lastSavedTimestamp);
      setIsRestoredFromAutoSave(true);
      return;
    }

    // Otherwise load most recent saved report or start clean
    if (scopedFieldReports.length > 0) {
      const first = scopedFieldReports[0];
      setSelectedReportId(first.id);
      setDraft(cloneReportToDraft(first));
      if (first.stores.length > 0) {
        setActiveStoreId(first.stores[0].id);
      }
    } else if (currentUser) {
      setDraft(
        createEmptyReportDraft(
          defaultProvince,
          currentUser.name,
          scopedFieldReports.length + 1
        )
      );
    }
  }, [scopedFieldReports, currentUser, defaultProvince]);

  // 2. Real-time auto-save to localStorage on every draft change
  useEffect(() => {
    if (!hasAutoLoadedInitialRef.current) return;
    setIsAutoSaving(true);
    const timer = window.setTimeout(() => {
      saveFieldReportDraft({
        draft,
        selectedReportId,
        activeStoreId,
        lastSavedTimestamp: Date.now(),
        userId: currentUser?.id,
      });
      setAutoSavedTimestamp(Date.now());
      setIsAutoSaving(false);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draft, selectedReportId, activeStoreId, currentUser?.id]);

  const activeSavedReport = useMemo(
    () => scopedFieldReports.find((r) => r.id === selectedReportId) || null,
    [scopedFieldReports, selectedReportId]
  );

  const activeReportNumber = useMemo(() => {
    if (!selectedReportId) return scopedFieldReports.length + 1;
    const idx = scopedFieldReports.findIndex((r) => r.id === selectedReportId);
    return idx >= 0 ? idx + 1 : scopedFieldReports.length + 1;
  }, [scopedFieldReports, selectedReportId]);

  const activeFormattedTitle = useMemo(
    () => formatFieldReportBadgeTitle(activeReportNumber, draft.province, draft.date),
    [activeReportNumber, draft.province, draft.date]
  );

  // Keep active store selector synced with available stores
  useEffect(() => {
    if (draft.stores.length === 0) {
      if (activeStoreId) setActiveStoreId('');
    } else if (!draft.stores.some((s) => s.id === activeStoreId)) {
      setActiveStoreId(draft.stores[0].id);
    }
  }, [draft.stores, activeStoreId]);

  const activeStore = useMemo(
    () => draft.stores.find((s) => s.id === activeStoreId) || draft.stores[0] || null,
    [draft.stores, activeStoreId]
  );

  const knownCustomersForProvince = useMemo(() => {
    const names = new Set<string>();
    scopedVisits
      .filter((v) => v.province === draft.province)
      .forEach((v) => names.add(v.customerName));
    return Array.from(names);
  }, [scopedVisits, draft.province]);

  const previewReportObject: FieldVisitReport = useMemo(
    () => ({
      id: selectedReportId || 'draft-preview',
      authorId: activeSavedReport?.authorId || currentUser?.id || 'draft-author',
      createdAt: activeSavedReport?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...draft,
    }),
    [draft, selectedReportId, activeSavedReport, currentUser?.id]
  );

  const modalReportObject: FieldVisitReport = useMemo(() => {
    if (previewScope === 'current' && activeStore) {
      return {
        ...previewReportObject,
        stores: [activeStore],
      };
    }
    return previewReportObject;
  }, [previewReportObject, previewScope, activeStore]);

  const allMergedManagerReports = useMemo(
    () =>
      buildAllToursManagerReports({
        savedReports: scopedFieldReports,
        currentDraft: draft,
        selectedReportId,
        currentUser,
      }),
    [scopedFieldReports, draft, selectedReportId, currentUser]
  );

  const allToursManagerOptions = useMemo(
    () => extractManagerFilterOptions(allMergedManagerReports),
    [allMergedManagerReports]
  );

  const allToursFilteredReports = useMemo(
    () =>
      buildAllToursManagerReports({
        savedReports: scopedFieldReports,
        currentDraft: draft,
        selectedReportId,
        currentUser,
        managerFilter: allToursManagerFilter,
      }),
    [scopedFieldReports, draft, selectedReportId, currentUser, allToursManagerFilter]
  );

  const allToursTotalVisitsCount = useMemo(
    () => allMergedManagerReports.reduce((sum, rep) => sum + (rep.stores?.length || 0), 0),
    [allMergedManagerReports]
  );

  const allToursFilteredVisitsCount = useMemo(
    () => allToursFilteredReports.reduce((sum, rep) => sum + (rep.stores?.length || 0), 0),
    [allToursFilteredReports]
  );

  const allChecklistStoreKeys = useMemo(() => {
    const keys: string[] = [];
    allToursFilteredReports.forEach((rep) => {
      (rep.stores || []).forEach((st) => {
        keys.push(getTourStoreCompositeKey(rep.id, st.id));
      });
    });
    return keys;
  }, [allToursFilteredReports]);

  const selectedAllToursReports = useMemo(
    () => filterReportsBySelectedStores(allToursFilteredReports, selectedStoreKeys),
    [allToursFilteredReports, selectedStoreKeys]
  );

  const selectedAllToursVisitsCount = useMemo(
    () => selectedAllToursReports.reduce((sum, rep) => sum + (rep.stores?.length || 0), 0),
    [selectedAllToursReports]
  );

  const toggleChecklistStoreKey = (key: string) => {
    setSelectedStoreKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSelectAllChecklistStores = () => {
    setSelectedStoreKeys(new Set(allChecklistStoreKeys));
  };

  const handleClearChecklistStores = () => {
    setSelectedStoreKeys(new Set());
  };

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleLoadSavedReport = (reportId: string) => {
    const target = scopedFieldReports.find((r) => r.id === reportId);
    if (!target) return;
    setSelectedReportId(target.id);
    setDraft(cloneReportToDraft(target));
    setActiveStoreId(target.stores[0]?.id || '');
    setIsStoreBoxOpen(true);
    setIsEditingStore(false);
    setStatusMessage(null);
  };

  const handleStartNewReport = () => {
    clearFieldReportDraft();
    setAutoSavedTimestamp(null);
    setIsRestoredFromAutoSave(false);
    setSelectedReportId(null);
    setDraft(
      createEmptyReportDraft(
        defaultProvince,
        currentUser?.name || 'مدير المبيعات',
        scopedFieldReports.length + 1
      )
    );
    setActiveStoreId('');
    setIsStoreBoxOpen(true);
    setIsEditingStore(false);
    setShowAddStoreForm(true);
    setStatusMessage(null);
  };

  const handleDiscardRestoredDraft = () => {
    clearFieldReportDraft();
    setIsRestoredFromAutoSave(false);
    setAutoSavedTimestamp(null);
    if (scopedFieldReports.length > 0) {
      const first = scopedFieldReports[0];
      setSelectedReportId(first.id);
      setDraft(cloneReportToDraft(first));
      if (first.stores.length > 0) {
        setActiveStoreId(first.stores[0].id);
      }
    } else {
      setDraft(
        createEmptyReportDraft(
          defaultProvince,
          currentUser?.name || 'مدير المبيعات',
          scopedFieldReports.length + 1
        )
      );
      setActiveStoreId('');
    }
    showStatus('success', 'تم مسح المسودة المؤقتة واستعادة الحالة الأصلية');
  };

  const handleOpenAddStoreAction = () => {
    setIsStoreBoxOpen(true);
    setShowAddStoreForm(true);
    window.setTimeout(() => {
      addStoreBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      newStoreNameInputRef.current?.focus();
    }, 80);
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      showStatus('error', 'يرجى إدخال عنوان التقرير الميداني قبل الحفظ');
      return;
    }
    setIsSaving(true);
    const payload = {
      ...draft,
      reportedStoreCount: draft.useAutoStoreCount
        ? draft.stores.length
        : draft.reportedStoreCount,
    };
    const res = await saveFieldReport(payload, selectedReportId || undefined);
    setIsSaving(false);

    if (!res.ok || !res.report) {
      showStatus('error', res.error || 'تعذر حفظ التقرير الميداني');
      return;
    }

    clearFieldReportDraft();
    setAutoSavedTimestamp(null);
    setIsRestoredFromAutoSave(false);
    setSelectedReportId(res.report.id);
    showStatus('success', 'تم حفظ تقرير الزيارة الميداني بنجاح في السجل السحابي');
    handleStartNewReport();
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDeleteReport) return;
    setIsDeleting(true);
    const res = await deleteFieldReport(confirmDeleteReport.id);
    setIsDeleting(false);
    if (!res.ok) {
      showStatus('error', res.error || 'تعذر حذف التقرير');
      setConfirmDeleteReport(null);
      return;
    }
    setConfirmDeleteReport(null);
    if (selectedReportId === confirmDeleteReport.id) {
      const remaining = scopedFieldReports.filter(
        (r) => r.id !== confirmDeleteReport.id
      );
      if (remaining.length > 0) {
        handleLoadSavedReport(remaining[0].id);
      } else {
        handleStartNewReport();
      }
    }
    showStatus('success', 'تم حذف التقرير الميداني');
  };

  // Store & product handlers
  const handleAddStore = () => {
    const trimmed = newStoreName.trim();
    if (!trimmed) {
      showStatus('error', 'يرجى كتابة اسم المحل / الزبون أولاً');
      return;
    }
    const newCol = createEmptyStoreColumn(trimmed, newStoreVisitDate || draft.date, {
      hasOrderOrInvoice: false,
      isReactivated: false,
      hasReturnsOrCompetition: false,
      storeType: newStoreType,
    });
    setDraft((prev) => ({
      ...prev,
      stores: [...prev.stores, newCol],
    }));
    setActiveStoreId(newCol.id);
    setIsStoreBoxOpen(true);
    setIsEditingStore(true);
    setShowAddStoreForm(false);
    setNewStoreName('');
    setNewStoreVisitDate('');
    setNewStoreType('مفرد');
  };

  const handleRemoveStore = (storeId: string) => {
    setDraft((prev) => {
      const nextCells = { ...prev.matrixCells };
      Object.keys(nextCells).forEach((key) => {
        if (key.endsWith(`__${storeId}`)) {
          delete nextCells[key];
        }
      });
      return {
        ...prev,
        stores: prev.stores.filter((s) => s.id !== storeId),
        matrixCells: nextCells,
      };
    });
  };

  const handleUpdateStore = (
    storeId: string,
    patch: Partial<FieldVisitStoreColumn>
  ) => {
    setDraft((prev) => ({
      ...prev,
      stores: prev.stores.map((s) => (s.id === storeId ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddProductRow = (nameOverride?: string, categoryOverride?: string) => {
    const prodName = (nameOverride || '').trim();
    if (!prodName) return;
    const alreadyExists = draft.matrixRows.some(
      (r) => r.productName.trim() === prodName
    );
    if (alreadyExists) {
      showStatus('error', `الصنف "${prodName}" موجود مسبقاً في قائمة حالة الرف`);
      return;
    }
    const newRow: FieldVisitMatrixRow = {
      id: `row-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      productName: prodName,
      category: categoryOverride || prodName,
    };
    setDraft((prev) => ({
      ...prev,
      matrixRows: [...prev.matrixRows, newRow],
    }));
  };

  const handleRemoveProductRow = (rowId: string) => {
    setDraft((prev) => {
      const nextCells = { ...prev.matrixCells };
      Object.keys(nextCells).forEach((key) => {
        if (key.startsWith(`${rowId}__`)) {
          delete nextCells[key];
        }
      });
      return {
        ...prev,
        matrixRows: prev.matrixRows.filter((r) => r.id !== rowId),
        matrixCells: nextCells,
      };
    });
  };

  const handleCycleCell = (rowId: string, storeId: string) => {
    const key = getMatrixCellKey(rowId, storeId);
    setDraft((prev) => {
      const current = prev.matrixCells[key];
      const nextStatus = cycleMatrixCellStatus(current);
      return {
        ...prev,
        matrixCells: {
          ...prev.matrixCells,
          [key]: nextStatus,
        },
      };
    });
  };

  const handleSetCellStatus = (
    rowId: string,
    storeId: string,
    status: MatrixCellStatus | ''
  ) => {
    const key = getMatrixCellKey(rowId, storeId);
    setDraft((prev) => {
      const next = { ...prev.matrixCells };
      if (!status) {
        delete next[key];
      } else {
        next[key] = status;
      }
      return {
        ...prev,
        matrixCells: next,
      };
    });
  };

  const handleUploadStorePhotoFromPreview = async (
    storeId: string,
    files: FileList | null,
    slotIdx?: number
  ) => {
    const selected = Array.from(files || []);
    if (selected.length === 0) return;
    try {
      let targetStore = draft.stores.find((s) => s.id === storeId);
      let targetReportId: string | null = null;
      if (!targetStore) {
        for (const rep of scopedFieldReports) {
          const match = rep.stores.find((s) => s.id === storeId);
          if (match) {
            targetStore = match;
            targetReportId = rep.id;
            break;
          }
        }
      }
      const currentPhotos = Array.isArray(targetStore?.photos)
        ? targetStore.photos.slice(0, 5)
        : [];
      const nextPhotos = [...currentPhotos];
      if (typeof slotIdx === 'number' && selected.length === 1) {
        const dataUrl = await resizeImageFileToDataUrl(selected[0]);
        const newPhoto: FieldVisitPhoto = {
          id: `sph-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
          dataUrl,
          caption: '',
        };
        if (slotIdx < nextPhotos.length) {
          nextPhotos[slotIdx] = newPhoto;
        } else {
          nextPhotos.push(newPhoto);
        }
      } else {
        const remaining = Math.max(0, 5 - nextPhotos.length);
        const batch = await Promise.all(
          selected.slice(0, remaining).map(async (file, idx) => {
            const dataUrl = await resizeImageFileToDataUrl(file);
            return {
              id: `sph-${Date.now()}-${idx}-${Math.floor(Math.random() * 9000 + 1000)}`,
              dataUrl,
              caption: '',
            };
          })
        );
        nextPhotos.push(...batch);
      }
      const updatedPhotos = nextPhotos.slice(0, 5);
      if (targetReportId) {
        const targetRep = scopedFieldReports.find((r) => r.id === targetReportId);
        if (targetRep) {
          const updatedReport: FieldVisitReport = {
            ...targetRep,
            stores: targetRep.stores.map((s) =>
              s.id === storeId ? { ...s, photos: updatedPhotos } : s
            ),
          };
          await saveFieldReport(updatedReport, targetReportId);
        }
      } else {
        handleUpdateStore(storeId, { photos: updatedPhotos });
      }
      showStatus('success', 'تمت إضافة صورة زيارة المحل بنجاح');
    } catch {
      showStatus('error', 'تعذر تحميل الصورة، تأكد من أن الملف صورة صالحة');
    }
  };

  const handleRemoveStorePhotoFromPreview = (storeId: string, photoId: string) => {
    let targetStore = draft.stores.find((s) => s.id === storeId);
    let targetReportId: string | null = null;
    if (!targetStore) {
      for (const rep of scopedFieldReports) {
        const match = rep.stores.find((s) => s.id === storeId);
        if (match) {
          targetStore = match;
          targetReportId = rep.id;
          break;
        }
      }
    }
    const currentPhotos = Array.isArray(targetStore?.photos) ? targetStore.photos : [];
    const updatedPhotos = currentPhotos.filter((p) => p.id !== photoId);
    if (targetReportId) {
      const targetRep = scopedFieldReports.find((r) => r.id === targetReportId);
      if (targetRep) {
        const updatedReport: FieldVisitReport = {
          ...targetRep,
          stores: targetRep.stores.map((s) =>
            s.id === storeId ? { ...s, photos: updatedPhotos } : s
          ),
        };
        void saveFieldReport(updatedReport, targetReportId);
      }
    } else {
      handleUpdateStore(storeId, {
        photos: updatedPhotos,
      });
    }
  };

  return (
    <>
      <div className="no-print space-y-3.5 sm:space-y-5 overflow-x-clip" dir="rtl">
        {/* Top Workspace Header & Saved Reports Switcher */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-300">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>التوثيق الميداني لمدراء المبيعات</span>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
                <span className="text-slate-600 dark:text-slate-400 font-bold tabular-nums">
                  {activeFormattedTitle}
                </span>

                {/* Real-time LocalStorage Auto-Save Indicator Badge */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border transition-all tabular-nums bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                  {isAutoSaving ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
                      <span className="text-amber-700 dark:text-amber-300 font-black">جاري الحفظ التلقائي...</span>
                    </>
                  ) : autoSavedTimestamp ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-emerald-800 dark:text-emerald-300 font-extrabold">
                        {formatAutoSaveTime(autoSavedTimestamp)}
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>الحفظ التلقائي مفعّل</span>
                    </>
                  )}
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black text-slate-950 dark:text-slate-100 truncate">
                تقرير زيارة مدير المبيعات الميداني
              </h1>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAllToursManagerFilter('__all__');
                  setSelectedStoreKeys(new Set());
                  setIsSelectStoresModalOpen(true);
                }}
                data-testid="top-all-manager-preview-btn"
                className="min-h-[48px] px-4 py-3 text-sm font-black bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 tabular-nums"
              >
                <Eye className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>معاينة التقرير</span>
                <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-emerald-900/70 text-emerald-50 whitespace-nowrap">
                  {formatNumber(allToursTotalVisitsCount, 0)} محل
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenAddStoreAction}
                data-testid="top-add-store-btn"
                className="min-h-[48px] px-5 py-3 text-sm sm:text-base font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Plus className="w-5 h-5 shrink-0" />
                <span>اضافة محل جديد للتقرير</span>
              </button>
            </div>
          </div>

          {/* Restored Auto-Save Draft Banner */}
          {isRestoredFromAutoSave && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs animate-in fade-in">
              <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>تم استعادة مدخلاتك غير المحفوظة تلقائياً من جهازك، بياناتك محفوظة بالكامل ولم تفقد أي مدخلات!</span>
              </div>
              <button
                type="button"
                onClick={handleDiscardRestoredDraft}
                className="px-3 py-1.5 text-xs font-black rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer self-start sm:self-auto shrink-0 transition-colors"
              >
                مسح المسودة والبدء من جديد
              </button>
            </div>
          )}

          {/* Manager Cards & Store Selector in place of Saved Reports Switcher */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                <span className="font-black text-slate-900 dark:text-slate-100">اختر المدير لعرض محلات التقارير الميدانية</span>
              </span>
            </div>

            {/* Unified Cards Grid: "الكل" card + Manager Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {/* "الكل" Card */}
              <button
                type="button"
                onClick={() => setSelectedManagerKey('__all__')}
                className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  selectedManagerKey === '__all__'
                    ? 'bg-indigo-700 text-white border-indigo-700 shadow-md ring-2 ring-indigo-500/20'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <div className="text-xs font-black truncate">الكل (كافة التقارير)</div>
                <div className="flex items-center justify-between text-[11px] opacity-90 font-bold tabular-nums">
                  <span>{formatNumber(scopedFieldReports.length, 0)} تقارير</span>
                  <span>{formatNumber(scopedFieldReports.reduce((s, r) => s + (r.stores?.length || 0), 0), 0)} محل</span>
                </div>
              </button>

              {/* Manager Cards */}
              {allToursManagerOptions.map((mgr) => {
                const isSelected = selectedManagerKey === mgr.key;
                return (
                  <button
                    key={mgr.key}
                    type="button"
                    onClick={() => setSelectedManagerKey(isSelected ? '__all__' : mgr.key)}
                    className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-700 text-white border-indigo-700 shadow-md ring-2 ring-indigo-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="text-xs font-black truncate">{mgr.authorName}</div>
                    <div className="flex items-center justify-between text-[11px] opacity-90 font-bold tabular-nums">
                      <span>{formatNumber(mgr.toursCount, 0)} تقارير</span>
                      <span>{formatNumber(mgr.storesCount, 0)} محل</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Store Names under selected manager (or all stores if '__all__') */}
            <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  <span>
                    {selectedManagerKey === '__all__'
                      ? 'جميع المحلات المزورة في كافة التقارير:'
                      : `المحلات المزورة في تقارير المدير (${allToursManagerOptions.find((m) => m.key === selectedManagerKey)?.authorName || ''}):`}
                  </span>
                </div>
                {selectedManagerKey !== '__all__' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAllToursManagerFilter(selectedManagerKey);
                      const matchingReports = scopedFieldReports.filter(
                        (rep) => getFieldReportManagerKey(rep) === selectedManagerKey
                      );
                      setSelectedStoreKeys(
                        new Set(
                          matchingReports.flatMap((rep) =>
                            (rep.stores || []).map((store) => getTourStoreCompositeKey(rep.id, store.id))
                          )
                        )
                      );
                      setIsSelectStoresModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <span>عرض التقرير الكلي للمدير (PDF)</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {(selectedManagerKey === '__all__'
                  ? scopedFieldReports.flatMap((rep) => (rep.stores || []).map((store) => ({ rep, store })))
                  : scopedFieldReports
                      .filter((rep) => getFieldReportManagerKey(rep) === selectedManagerKey)
                      .flatMap((rep) => (rep.stores || []).map((store) => ({ rep, store })))
                ).map(({ rep, store }) => {
                  const isCurrentStore = activeStore?.id === store.id;
                  return (
                    <button
                      key={`${rep.id}-${store.id}`}
                      type="button"
                      onClick={() => {
                        handleLoadSavedReport(rep.id);
                        setActiveStoreId(store.id);
                      }}
                      className={`px-3 py-2 rounded-xl border text-xs font-black transition-all cursor-pointer flex items-center gap-2 tabular-nums ${
                        isCurrentStore
                          ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-500/20'
                          : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-indigo-100 dark:hover:bg-indigo-900'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                      <span>{store.storeName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-bold">
                        {rep.province}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {statusMessage && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}
        </section>

        {/* Per-Store Reports Workspace (Standalone Per-Tour Report Tab Hidden) */}
        <div className="space-y-4">
            {/* Top of Tab 2: Store Name Toggle + Delete / Edit / Preview + Store Selector */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
              {/* Active Store Action Row at the very top of Tab 2 */}
              {activeStore ? (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  {/* Button with Selected Store Name to toggle box underneath */}
                  <button
                    type="button"
                    aria-expanded={isStoreBoxOpen}
                    onClick={() => setIsStoreBoxOpen((prev) => !prev)}
                    className={`min-h-[46px] px-4 py-2 rounded-xl border text-right font-black text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isStoreBoxOpen
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-200 border-indigo-300 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Store className="w-4 h-4 shrink-0" />
                      <span className="truncate">{activeStore.storeName}</span>
                    </div>
                    {isStoreBoxOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {/* Adjacent Action Buttons: Delete Report, Edit, Preview Report */}
                  <div className="grid grid-cols-3 sm:flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsStoreBoxOpen(true);
                        setIsEditingStore((prev) => !prev);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 text-xs font-black rounded-xl border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        isEditingStore
                          ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>{isEditingStore ? 'عرض التقرير' : 'تعديل'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPreviewScope('current');
                        setIsPreviewOpen(true);
                      }}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-black bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>معاينة التقرير</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteStore(activeStore)}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-black bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-600 text-rose-700 dark:text-rose-200 hover:text-white border border-rose-200 dark:border-rose-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>حذف التقرير</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-black text-slate-950 dark:text-slate-100">
                    <Store className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    <span>تقارير المحلات المنفصلة داخل الجولة</span>
                  </div>
                </div>
              )}

              {/* Store Switcher Pills + Add New Store Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                {draft.stores.length > 0 ? (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 w-full sm:w-auto sm:flex-wrap sm:flex-1">
                    {draft.stores.map((storeItem, idx) => {
                      const isSelected = activeStore?.id === storeItem.id;
                      const availCount = storeItem.availableItems?.length || 0;
                      const unavailCount = storeItem.unavailableItems?.length || 0;
                      return (
                        <button
                          key={storeItem.id}
                          type="button"
                          onClick={() => {
                            setActiveStoreId(storeItem.id);
                            setIsStoreBoxOpen(true);
                          }}
                          className={`shrink-0 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-black transition-colors cursor-pointer flex items-center gap-2 ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-indigo-700 text-white border-slate-900 dark:border-indigo-700'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          <span className="tabular-nums opacity-80 shrink-0">
                            #{formatNumber(idx + 1, 0)}
                          </span>
                          <span className="truncate max-w-[140px] sm:max-w-none">
                            {storeItem.storeName}
                          </span>
                          {(availCount > 0 || unavailCount > 0) && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums shrink-0 ${
                                isSelected
                                  ? 'bg-slate-800 dark:bg-indigo-800 text-slate-100'
                                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {formatNumber(availCount, 0)}/{formatNumber(unavailCount, 0)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    لم تتم إضافة محلات بعد
                  </span>
                )}

                {draft.stores.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (showAddStoreForm) {
                        setShowAddStoreForm(false);
                      } else {
                        handleOpenAddStoreAction();
                      }
                    }}
                    data-testid="tab-add-store-btn"
                    className="min-h-[48px] px-5 py-3 text-sm sm:text-base font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 self-stretch sm:self-auto"
                  >
                    <Plus className="w-5 h-5 shrink-0" />
                    <span>{showAddStoreForm ? 'إخفاء نموذج إضافة المحل' : 'اضافة محل جديد للتقرير'}</span>
                  </button>
                )}
              </div>

              {/* Add New Store Bar (Always shown if 0 stores, or toggled when stores exist) */}
              {(draft.stores.length === 0 || showAddStoreForm) && (
                <div
                  ref={addStoreBoxRef}
                  id="add-store-form-box"
                  className="bg-slate-50 dark:bg-slate-800/80 border-2 border-indigo-200 dark:border-indigo-800 rounded-2xl p-3.5 sm:p-4 space-y-3"
                >
                  <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    <span>اضافة محل جديد للتقرير</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                    <div className="col-span-2 sm:col-span-5">
                      <input
                        ref={newStoreNameInputRef}
                        type="text"
                        list="known-province-stores"
                        value={newStoreName}
                        onChange={(e) => setNewStoreName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddStore();
                          }
                        }}
                        placeholder="اسم المحل أو الزبون..."
                        aria-label="اسم المحل الجديد"
                        className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-950 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none"
                      />
                      <datalist id="known-province-stores">
                        {knownCustomersForProvince.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>

                    <div className="col-span-1 sm:col-span-3">
                      <input
                        type="date"
                        value={newStoreVisitDate || draft.date}
                        onChange={(e) => setNewStoreVisitDate(e.target.value)}
                        aria-label="تاريخ زيارة المحل"
                        className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-950 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none tabular-nums"
                      />
                    </div>

                    <div className="col-span-1 sm:col-span-2">
                      <select
                        value={newStoreType}
                        onChange={(e) => setNewStoreType(e.target.value as StoreType)}
                        aria-label="نوع المحل الجديد"
                        className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-950 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none"
                      >
                        <option value="مفرد">مفرد</option>
                        <option value="جملة">جملة</option>
                        <option value="مول">مول</option>
                      </select>
                    </div>

                    <div className="col-span-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddStore}
                        className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>اضافة المحل</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Box Directly Underneath Selected Store Name Button */}
              {activeStore && isStoreBoxOpen && (
                <div className="border-2 border-indigo-200 dark:border-indigo-800 rounded-2xl p-3 sm:p-5 bg-slate-50/50 dark:bg-slate-800/40 space-y-4">
                  {isEditingStore ? (
                    <FieldVisitStoreEditor
                      store={activeStore}
                      storeIndex={Math.max(
                        0,
                        draft.stores.findIndex((s) => s.id === activeStore.id)
                      )}
                      totalStores={draft.stores.length}
                      reportDate={draft.date}
                      reportTitle={draft.title}
                      reportProvince={draft.province}
                      reportRouteName={draft.routeName}
                      reportAuthorName={draft.authorName}
                      fallbackActivities={draft.activities}
                      fallbackThreats={draft.threats}
                      fallbackRecommendations={draft.recommendations}
                      products={products}
                      categories={categories}
                      matrixRows={draft.matrixRows}
                      matrixCells={draft.matrixCells}
                      onUpdateStore={handleUpdateStore}
                      onRemoveStore={(storeId) => {
                        const target = draft.stores.find((s) => s.id === storeId) || null;
                        setConfirmDeleteStore(target);
                      }}
                      onCycleCell={handleCycleCell}
                      onSetCellStatus={handleSetCellStatus}
                      onAddProductRow={handleAddProductRow}
                      onRemoveProductRow={handleRemoveProductRow}
                      onResetDefaultRows={() =>
                        setDraft((p) => ({
                          ...p,
                          matrixRows: createDefaultMatrixRows(),
                        }))
                      }
                      addCatalogProduct={addProduct}
                      addCategory={addCategory}
                      hideBanner
                      autoSavedTimestamp={autoSavedTimestamp}
                      isAutoSaving={isAutoSaving}
                    />
                  ) : (
                    (() => {
                      const avail = activeStore.availableItems || [];
                      const unavail = activeStore.unavailableItems || [];
                      const stActivities = Array.isArray(activeStore.activities)
                        ? activeStore.activities
                        : [];
                      const stThreats = Array.isArray(activeStore.threats)
                        ? activeStore.threats
                        : [];
                      const stRecs = Array.isArray(activeStore.recommendations)
                        ? activeStore.recommendations
                        : [];
                      const stPhotos = Array.isArray(activeStore.photos)
                        ? activeStore.photos
                        : [];

                      return (
                        <div className="space-y-4">
                          {/* Store Report Summary Box Header */}
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 tabular-nums">
                                <span className="text-indigo-800 dark:text-indigo-300 font-black">
                                  {activeStore.storeType || 'مفرد'}
                                </span>
                                <span>·</span>
                                <span>تاريخ الزيارة: {activeStore.visitDate || draft.date}</span>
                              </div>
                              <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-slate-100">
                                تقرير المحل: {activeStore.storeName}
                              </h3>
                            </div>
                          </div>

                          {/* Store Summary Metrics */}
                          <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                الأصناف المتوفرة
                              </div>
                              <div className="text-lg font-black text-emerald-800 dark:text-emerald-300 mt-0.5">
                                {formatNumber(avail.length, 0)} صنف
                              </div>
                            </div>
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                النواقص المسجلة
                              </div>
                              <div className="text-lg font-black text-rose-700 dark:text-rose-300 mt-0.5">
                                {formatNumber(unavail.length, 0)} صنف
                              </div>
                            </div>
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                صور الزيارة
                              </div>
                              <div className="text-lg font-black text-indigo-800 dark:text-indigo-300 mt-0.5">
                                {formatNumber(stPhotos.length, 0)} صور
                              </div>
                            </div>
                          </div>

                          {/* Available Items Summary */}
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-2">
                            <h4 className="text-xs sm:text-sm font-black text-slate-950 dark:text-slate-100">
                              الأصناف المتوفرة ({formatNumber(avail.length, 0)})
                            </h4>
                            {avail.length > 0 ? (
                              <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs tabular-nums">
                                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                                    <tr>
                                      <th className="py-2 px-2.5 font-black w-12">#</th>
                                      <th className="py-2 px-2.5 font-black">الصنف</th>
                                      <th className="py-2 px-2.5 font-black">المنتج</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {avail.map((item, idx) => (
                                      <tr key={item.productId}>
                                        <td className="py-2 px-2.5 text-slate-500 dark:text-slate-400 font-bold">
                                          {formatNumber(idx + 1, 0)}
                                        </td>
                                        <td className="py-2 px-2.5 text-slate-700 dark:text-slate-300 font-semibold">
                                          {item.category}
                                        </td>
                                        <td className="py-2 px-2.5 text-slate-950 dark:text-slate-100 font-black">
                                          {item.productName}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                                لا توجد أصناف متوفرة مسجلة لهذا المحل — اضغط «تعديل» لإضافتها.
                              </p>
                            )}
                          </div>

                          {/* Unavailable Items Summary */}
                          {unavail.length > 0 && (
                            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-3.5 space-y-2">
                              <h4 className="text-xs sm:text-sm font-black text-rose-900 dark:text-rose-300">
                                الأصناف غير المتوفرة وأسبابها ({formatNumber(unavail.length, 0)})
                              </h4>
                              <ul className="space-y-1.5 text-xs">
                                {unavail.map((u, idx) => (
                                  <li
                                    key={`${u.productId}-${idx}`}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-rose-50/50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/70 rounded-lg px-3 py-2"
                                  >
                                    <span className="font-black text-slate-950 dark:text-slate-100">
                                      #{formatNumber(idx + 1, 0)} · {u.productName}
                                    </span>
                                    <span className="font-semibold text-rose-900 dark:text-rose-200">{u.reason}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Narrative Summary Axes */}
                          {(stActivities.length > 0 ||
                            stThreats.length > 0 ||
                            stRecs.length > 0) && (
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                              <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 rounded-xl p-3 space-y-1.5">
                                <div className="text-xs font-black text-emerald-900 dark:text-emerald-300">
                                  النشاطات ({formatNumber(stActivities.length, 0)})
                                </div>
                                {stActivities.length > 0 ? (
                                  <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200 list-disc pr-4">
                                    {stActivities.map((a, i) => (
                                      <li key={i}>{a}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[11px] text-slate-400">لا توجد نشاطات</p>
                                )}
                              </div>

                              <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 rounded-xl p-3 space-y-1.5">
                                <div className="text-xs font-black text-amber-900 dark:text-amber-300">
                                  التهديدات ({formatNumber(stThreats.length, 0)})
                                </div>
                                {stThreats.length > 0 ? (
                                  <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200 list-disc pr-4">
                                    {stThreats.map((t, i) => (
                                      <li key={i}>{t}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[11px] text-slate-400">لا توجد تهديدات</p>
                                )}
                              </div>

                              <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-xl p-3 space-y-1.5">
                                <div className="text-xs font-black text-indigo-900 dark:text-indigo-300">
                                  التوصيات ({formatNumber(stRecs.length, 0)})
                                </div>
                                {stRecs.length > 0 ? (
                                  <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200 list-disc pr-4">
                                    {stRecs.map((r, i) => (
                                      <li key={i}>{r}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[11px] text-slate-400">لا توجد توصيات</p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Photos Preview Grid */}
                          {stPhotos.length > 0 && (
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-2">
                              <h4 className="text-xs sm:text-sm font-black text-slate-950 dark:text-slate-100">
                                صور الزيارة ({formatNumber(stPhotos.length, 0)})
                              </h4>
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                                {stPhotos.map((p, idx) => (
                                  <div
                                    key={p.id}
                                    className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800"
                                  >
                                    <img
                                      src={p.dataUrl}
                                      alt={p.caption || `صورة ${idx + 1}`}
                                      className="w-full h-28 object-cover"
                                    />
                                    {p.caption && (
                                      <div className="p-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                        {p.caption}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              )}
            </section>
          </div>

        {/* Bottom Save Report Action Bar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            {statusMessage ? (
              <div
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                راجع بيانات المحلات والأصناف والصور قبل حفظ التقرير الحالي في السجل.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="min-h-[44px] sm:min-w-[210px] px-5 py-2.5 text-sm font-black bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shrink-0"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? 'جاري الحفظ...' : 'حفظ التقرير الحالي'}</span>
          </button>
        </section>
      </div>

      {/* Store Checklist Selection Modal (Triggered by top Preview button) */}
      {isSelectStoresModalOpen && (
        <div
          data-testid="select-stores-preview-modal"
          className="no-print fixed inset-0 z-50 bg-slate-900/70 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CheckSquare className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100">
                    اختيار المحلات لمعاينة التقرير وتنزيل PDF
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    ضع علامة صح (✓) على المحلات المطلوبة ثم اضغط معاينة لعرضها وتنزيلها كملف PDF
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsSelectStoresModalOpen(false)}
                aria-label="إغلاق نافذة اختيار المحلات"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & Bulk Actions Bar */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
              {(currentUser?.role === 'super_admin' || currentUser?.role === 'sda_manager') &&
                allToursManagerOptions.length > 1 && (
                  <select
                    aria-label="تصفية التقرير الكلي حسب المدير"
                    data-testid="all-tours-manager-filter"
                    value={allToursManagerFilter}
                    onChange={(e) => {
                      setAllToursManagerFilter(e.target.value);
                      setSelectedStoreKeys(new Set());
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 text-xs font-black bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl outline-none cursor-pointer"
                  >
                    <option value="__all__">
                      جميع المدراء وكل الجولات ({formatNumber(allToursTotalVisitsCount, 0)} محل)
                    </option>
                    {allToursManagerOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.authorName} ({formatNumber(opt.storesCount, 0)} محل ·{' '}
                        {formatNumber(opt.toursCount, 0)} جولة)
                      </option>
                    ))}
                  </select>
                )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="select-all-stores-btn"
                    onClick={handleSelectAllChecklistStores}
                    disabled={allChecklistStoreKeys.length === 0}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-black bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white rounded-xl transition-colors cursor-pointer"
                  >
                    تحديد الكل ({formatNumber(allChecklistStoreKeys.length, 0)})
                  </button>
                  <button
                    type="button"
                    data-testid="clear-all-stores-btn"
                    onClick={handleClearChecklistStores}
                    disabled={selectedAllToursVisitsCount === 0}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors cursor-pointer"
                  >
                    إلغاء التحديد
                  </button>
                </div>

                <div className="text-xs font-black text-slate-800 dark:text-slate-200 tabular-nums">
                  المحدد: {formatNumber(selectedAllToursVisitsCount, 0)} من{' '}
                  {formatNumber(allToursFilteredVisitsCount, 0)} محل
                </div>
              </div>
            </div>

            {/* Scrollable Store Checklist */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
              {allToursFilteredVisitsCount === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-slate-600 dark:text-slate-400">
                  لا توجد محلات مسجلة للمعاينة حتى الآن.
                </div>
              ) : (
                allToursFilteredReports.map((rep, repIdx) => {
                  const tourTitle = formatFieldReportBadgeTitle(repIdx + 1, rep.province, rep.date);
                  const repKeys = (rep.stores || []).map((st) =>
                    getTourStoreCompositeKey(rep.id, st.id)
                  );
                  const allTourSelected =
                    repKeys.length > 0 && repKeys.every((k) => selectedStoreKeys.has(k));

                  return (
                    <div
                      key={rep.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900"
                    >
                      <div className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                        <div className="font-black text-slate-900 dark:text-slate-100 truncate tabular-nums">
                          {tourTitle} · {rep.authorName}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStoreKeys((prev) => {
                              const next = new Set(prev);
                              if (allTourSelected) {
                                repKeys.forEach((k) => next.delete(k));
                              } else {
                                repKeys.forEach((k) => next.add(k));
                              }
                              return next;
                            });
                          }}
                          className="shrink-0 text-[11px] font-black text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                        >
                          {allTourSelected ? 'إلغاء المجموعة' : 'تحديد المجموعة'}
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(rep.stores || []).map((st) => {
                          const compositeKey = getTourStoreCompositeKey(rep.id, st.id);
                          const isChecked = selectedStoreKeys.has(compositeKey);
                          const availCount = st.availableItems?.length || 0;
                          const unavailCount = st.unavailableItems?.length || 0;
                          const photosCount = st.photos?.length || 0;

                          return (
                            <label
                              key={compositeKey}
                              data-testid={`store-checklist-item-${st.id}`}
                              className={`min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                isChecked
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleChecklistStoreKey(compositeKey)}
                                  className="w-5 h-5 rounded accent-emerald-700 cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-sm font-black text-slate-950 dark:text-slate-100 truncate">
                                    {st.storeName}
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                                    {st.storeType || 'مفرد'} · {st.visitDate || rep.date}
                                  </div>
                                </div>
                              </div>

                              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                                <span>{formatNumber(availCount, 0)} متوفر</span>
                                <span className="mx-1 text-slate-300 dark:text-slate-600">·</span>
                                <span>{formatNumber(unavailCount, 0)} نقص</span>
                                {photosCount > 0 && (
                                  <>
                                    <span className="mx-1 text-slate-300 dark:text-slate-600">·</span>
                                    <span>{formatNumber(photosCount, 0)} صور</span>
                                  </>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsSelectStoresModalOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>

              <button
                type="button"
                data-testid="confirm-selected-stores-preview-btn"
                disabled={selectedAllToursVisitsCount === 0}
                onClick={() => {
                  setIsSelectStoresModalOpen(false);
                  setPreviewScope('all_tours');
                  setIsPreviewOpen(true);
                }}
                className="min-h-[44px] px-5 py-2 text-xs sm:text-sm font-black bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl cursor-pointer flex items-center gap-2 tabular-nums"
              >
                <Eye className="w-4 h-4 shrink-0" />
                <span>معاينة التقرير ({formatNumber(selectedAllToursVisitsCount, 0)} محل)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print / PDF Preview Modal */}
      {isPreviewOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex flex-col"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-slate-950 dark:text-slate-100 truncate">
                    {previewScope === 'all_tours'
                      ? 'معاينة التقرير للمحلات المختارة (PDF / A4)'
                      : previewScope === 'current' && activeStore
                      ? `معاينة التقرير الحالي للمحل: ${activeStore.storeName} (PDF / A4)`
                      : 'معاينة التقرير النهائي للطباعة والتصدير (PDF / A4)'}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate tabular-nums">
                    {previewScope === 'all_tours'
                      ? `يعرض ${formatNumber(selectedAllToursVisitsCount, 0)} محل مختار في ${formatNumber(selectedAllToursReports.length, 0)} جولة — جاهز لتنزيل PDF أو الطباعة`
                      : previewScope === 'current' && activeStore
                      ? 'يُعرض ويُحفظ هذا المحل وحده فقط في ورقة A4 مستقلة'
                      : 'يُعرض كل محل في ورقة A4 مستقلة — اختر اتجاه الورقة ثم اضغط حفظ PDF أو طباعة'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer shrink-0"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {previewScope === 'all_tours' && (
                <button
                  type="button"
                  data-testid="change-selected-stores-btn"
                  onClick={() => {
                    setIsPreviewOpen(false);
                    setIsSelectStoresModalOpen(true);
                  }}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-black bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>تغيير المحلات المختارة</span>
                </button>
              )}

              <div className="grid grid-cols-2 sm:inline-flex flex-1 sm:flex-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setPrintOrientation('portrait')}
                  className={`min-h-[38px] px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    printOrientation === 'portrait'
                      ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  A4 عمودي
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrientation('landscape')}
                  className={`min-h-[38px] px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    printOrientation === 'landscape'
                      ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  A4 أفقي
                </button>
              </div>

              <button
                type="button"
                disabled={isExportingPdf || (previewScope === 'all_tours' && selectedAllToursVisitsCount === 0)}
                onClick={async () => {
                  if (!previewCaptureRef.current) return;
                  setIsExportingPdf(true);
                  try {
                    const safeName =
                      previewScope === 'current' && activeStore
                        ? activeStore.storeName.replace(/[\\/:*?"<>|]/g, '_')
                        : previewScope === 'all_tours'
                        ? (allToursManagerFilter === '__all__'
                            ? 'المحلات_المختارة'
                            : allToursManagerOptions.find((o) => o.key === allToursManagerFilter)?.authorName || 'المدير'
                          ).replace(/[\\/:*?"<>|]/g, '_')
                        : draft.province.replace(/[\\/:*?"<>|]/g, '_');
                    const pdfFilename =
                      previewScope === 'all_tours'
                        ? `تقرير_المحلات_المختارة_${safeName}_${getTodayLocalYYYYMMDD()}.pdf`
                        : previewScope === 'current' && activeStore
                        ? `تقرير_محل_${safeName}_${draft.date}.pdf`
                        : `تقرير_ميداني_${safeName}_${draft.date}.pdf`;
                    const { exportElementToA4Pdf } = await import('../utils/pdfExport');
                    await exportElementToA4Pdf(previewCaptureRef.current, {
                      filename: pdfFilename,
                      orientation: printOrientation,
                      fitSinglePage: true,
                      pageSelector: '[data-store-report-page="true"]',
                    });
                  } finally {
                    setIsExportingPdf(false);
                  }
                }}
                className="min-h-[42px] flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-black bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white rounded-xl cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExportingPdf ? 'جاري التجهيز...' : 'حفظ PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-black bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="hidden lg:flex min-h-[42px] items-center gap-1 px-3.5 py-2 text-xs font-black bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>إغلاق المعاينة</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden p-1.5 sm:p-3 bg-slate-200/80 dark:bg-slate-950 space-y-3">
            {previewScope === 'all_tours' && selectedAllToursReports.length > 0 && (
              <div
                data-testid="all-tours-summary-bar"
                className="max-w-[940px] mx-auto bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="font-black text-slate-950 dark:text-slate-100 tabular-nums">
                  ملخص المحلات المختارة ({formatNumber(selectedAllToursVisitsCount, 0)} محل ضمن{' '}
                  {formatNumber(selectedAllToursReports.length, 0)} جولة):
                </div>
                <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                  {selectedAllToursReports.map((rep, idx) => (
                    <span
                      key={rep.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold text-[11px]"
                    >
                      {formatFieldReportBadgeTitle(idx + 1, rep.province, rep.date)} ({formatNumber(rep.stores.length, 0)} محل)
                    </span>
                  ))}
                </div>
              </div>
            )}

            <PrintableFieldVisitReport
              report={modalReportObject}
              reports={previewScope === 'all_tours' ? selectedAllToursReports : undefined}
              orientation={printOrientation}
              mode="preview"
              onUploadStorePhoto={(storeId, files, slotIdx) => {
                void handleUploadStorePhotoFromPreview(storeId, files, slotIdx);
              }}
              onRemoveStorePhoto={handleRemoveStorePhotoFromPreview}
            />
          </div>

          {/* Offscreen clean capture copy for crisp A4 PDF export */}
          <div
            aria-hidden="true"
            className="fixed -left-[10000px] top-0 pointer-events-none"
          >
            <PrintableFieldVisitReport
              ref={previewCaptureRef}
              report={modalReportObject}
              reports={previewScope === 'all_tours' ? selectedAllToursReports : undefined}
              orientation={printOrientation}
              mode="capture"
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteReport && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black">تأكيد حذف التقرير الميداني</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف التقرير{' '}
              <strong className="text-slate-950 dark:text-slate-100">"{confirmDeleteReport.title}"</strong>{' '}
              بتاريخ <strong className="tabular-nums">{confirmDeleteReport.date}</strong>؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                disabled={isDeleting}
                className="min-h-[44px] px-4 py-2 text-xs font-black bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white rounded-xl cursor-pointer"
              >
                {isDeleting ? 'جاري الحذف...' : 'نعم، حذف التقرير'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Store Report Confirmation Modal */}
      {confirmDeleteStore && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black">تأكيد حذف تقرير المحل</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف تقرير المحل{' '}
              <strong className="text-slate-950 dark:text-slate-100">"{confirmDeleteStore.storeName}"</strong> من هذه الجولة؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteStore(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRemoveStore(confirmDeleteStore.id);
                  setConfirmDeleteStore(null);
                  setIsEditingStore(false);
                  showStatus('success', `تم حذف تقرير المحل "${confirmDeleteStore.storeName}"`);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-black bg-rose-700 hover:bg-rose-800 text-white rounded-xl cursor-pointer"
              >
                نعم، حذف التقرير
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print-Only Sheet */}
      <PrintableFieldVisitReport
        report={isPreviewOpen ? modalReportObject : previewReportObject}
        reports={isPreviewOpen && previewScope === 'all_tours' ? selectedAllToursReports : undefined}
        orientation={printOrientation}
        mode="print"
      />
    </>
  );
};
