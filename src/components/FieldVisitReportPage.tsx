import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Lightbulb,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  Store,
  Trash2,
  X,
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
  canDeleteFieldReport,
  computeFieldVisitKPIs,
  createDefaultMatrixRows,
  createEmptyStoreColumn,
  cycleMatrixCellStatus,
  getMatrixCellKey,
} from '../utils/fieldVisitLogic';
import { formatNumber, formatWeight, getTodayLocalYYYYMMDD } from '../utils/formatters';
import { resizeImageFileToDataUrl } from '../utils/imageResize';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { FieldVisitStoreEditor } from './FieldVisitStoreEditor';
import { PrintableFieldVisitReport } from './PrintableFieldVisitReport';

const PROVINCES: Province[] = ['تكريت', 'الأنبار', 'ديالى'];

function createEmptyReportDraft(
  province: Province,
  authorName: string
): Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'> {
  const today = getTodayLocalYYYYMMDD();
  return {
    title: `تقرير الجولة الميدانية — محافظة ${province}`,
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

  // Tab navigation: Tab 1 = overall tour report for manager, Tab 2 = per-store individual reports
  const [reportMainTab, setReportMainTab] = useState<'overall' | 'stores'>('overall');
  const [mobileAxisTab, setMobileAxisTab] = useState<
    'activities' | 'threats' | 'recommendations'
  >('activities');

  // Narrative inputs for overall tour report (Manager Strategic Overview)
  const [newOverallActivity, setNewOverallActivity] = useState('');
  const [newOverallThreat, setNewOverallThreat] = useState('');
  const [newOverallRecommendation, setNewOverallRecommendation] = useState('');

  // Inputs for adding a new store to the report
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreType, setNewStoreType] = useState<StoreType>('مفرد');
  const [newStoreVisitDate, setNewStoreVisitDate] = useState('');
  const [newStoreOrder, setNewStoreOrder] = useState(true);
  const [newStoreReactivated, setNewStoreReactivated] = useState(false);
  const [newStoreIssue, setNewStoreIssue] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [isStoreBoxOpen, setIsStoreBoxOpen] = useState<boolean>(true);
  const [isEditingStore, setIsEditingStore] = useState<boolean>(false);
  const [isEditingOverall, setIsEditingOverall] = useState<boolean>(false);
  const [showAddStoreForm, setShowAddStoreForm] = useState<boolean>(false);
  const [confirmDeleteStore, setConfirmDeleteStore] =
    useState<FieldVisitStoreColumn | null>(null);
  const [confirmClearDraft, setConfirmClearDraft] = useState<boolean>(false);

  // UI feedback & modals
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<'all' | 'current'>('all');
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>(
    'portrait'
  );
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [confirmDeleteReport, setConfirmDeleteReport] =
    useState<FieldVisitReport | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const previewCaptureRef = useRef<HTMLDivElement | null>(null);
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

  // Load most recent scoped report automatically on initial visit if available
  useEffect(() => {
    if (hasAutoLoadedInitialRef.current) return;
    if (scopedFieldReports.length > 0) {
      const first = scopedFieldReports[0];
      hasAutoLoadedInitialRef.current = true;
      setSelectedReportId(first.id);
      setDraft(cloneReportToDraft(first));
      setIsEditingOverall(false);
      if (first.stores.length > 0) {
        setActiveStoreId(first.stores[0].id);
      }
    } else if (currentUser) {
      hasAutoLoadedInitialRef.current = true;
      setDraft(createEmptyReportDraft(defaultProvince, currentUser.name));
      setIsEditingOverall(true);
    }
  }, [scopedFieldReports, currentUser, defaultProvince]);

  const activeSavedReport = useMemo(
    () => scopedFieldReports.find((r) => r.id === selectedReportId) || null,
    [scopedFieldReports, selectedReportId]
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

  const kpis = useMemo(() => computeFieldVisitKPIs(draft), [draft]);

  const totalAvailableItemsAcrossStores = useMemo(
    () => draft.stores.reduce((s, st) => s + (st.availableItems?.length || 0), 0),
    [draft.stores]
  );

  const totalUnavailableItemsAcrossStores = useMemo(
    () => draft.stores.reduce((s, st) => s + (st.unavailableItems?.length || 0), 0),
    [draft.stores]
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
    setIsEditingOverall(false);
    setStatusMessage(null);
  };

  const handleStartNewReport = () => {
    setSelectedReportId(null);
    setDraft(
      createEmptyReportDraft(defaultProvince, currentUser?.name || 'مدير المبيعات')
    );
    setActiveStoreId('');
    setIsStoreBoxOpen(true);
    setIsEditingStore(false);
    setIsEditingOverall(true);
    setStatusMessage(null);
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

    setSelectedReportId(res.report.id);
    showStatus('success', 'تم حفظ تقرير الزيارة الميداني بنجاح');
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

  const handleClearFieldTourConfirmed = async () => {
    if (activeSavedReport) {
      if (!currentUser || !canDeleteFieldReport(activeSavedReport, currentUser)) {
        setConfirmClearDraft(false);
        showStatus('error', 'لا تملك صلاحية مسح هذا التقرير المحفوظ من السجل');
        return;
      }
      setIsDeleting(true);
      const res = await deleteFieldReport(activeSavedReport.id);
      setIsDeleting(false);
      if (!res.ok) {
        setConfirmClearDraft(false);
        showStatus('error', res.error || 'تعذر مسح تقرير الجولة الميدانية من سجل التقارير');
        return;
      }
      setConfirmClearDraft(false);
      handleStartNewReport();
      showStatus('success', 'تم مسح تقرير الجولة الميدانية وحذفه من سجل التقارير المحفوظة');
      return;
    }

    setConfirmClearDraft(false);
    handleStartNewReport();
    showStatus('success', 'تم مسح مسودة تقرير الجولة الميدانية والبدء بتقرير جديد');
  };

  // Overall tour narrative bullet management (Manager Overview)
  const handleAddOverallActivity = (preset?: string) => {
    const text = (preset ?? newOverallActivity).trim();
    if (!text) return;
    setDraft((p) => ({ ...p, activities: [...p.activities, text] }));
    setNewOverallActivity('');
  };

  const handleRemoveOverallActivity = (idx: number) => {
    setDraft((p) => ({
      ...p,
      activities: p.activities.filter((_, i) => i !== idx),
    }));
  };

  const handleAddOverallThreat = (preset?: string) => {
    const text = (preset ?? newOverallThreat).trim();
    if (!text) return;
    setDraft((p) => ({ ...p, threats: [...p.threats, text] }));
    setNewOverallThreat('');
  };

  const handleRemoveOverallThreat = (idx: number) => {
    setDraft((p) => ({
      ...p,
      threats: p.threats.filter((_, i) => i !== idx),
    }));
  };

  const handleAddOverallRecommendation = (preset?: string) => {
    const text = (preset ?? newOverallRecommendation).trim();
    if (!text) return;
    setDraft((p) => ({ ...p, recommendations: [...p.recommendations, text] }));
    setNewOverallRecommendation('');
  };

  const handleRemoveOverallRecommendation = (idx: number) => {
    setDraft((p) => ({
      ...p,
      recommendations: p.recommendations.filter((_, i) => i !== idx),
    }));
  };

  // Store & product handlers
  const handleAddStore = () => {
    const trimmed = newStoreName.trim();
    if (!trimmed) {
      showStatus('error', 'يرجى كتابة اسم المحل / الزبون أولاً');
      return;
    }
    const newCol = createEmptyStoreColumn(trimmed, newStoreVisitDate || draft.date, {
      hasOrderOrInvoice: newStoreOrder,
      isReactivated: newStoreReactivated,
      hasReturnsOrCompetition: newStoreIssue,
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
    setNewStoreOrder(true);
    setNewStoreReactivated(false);
    setNewStoreIssue(false);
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
      const targetStore = draft.stores.find((s) => s.id === storeId);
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
        for (const file of selected.slice(0, remaining)) {
          const dataUrl = await resizeImageFileToDataUrl(file);
          nextPhotos.push({
            id: `sph-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
            dataUrl,
            caption: '',
          });
        }
      }
      handleUpdateStore(storeId, { photos: nextPhotos.slice(0, 5) });
      showStatus('success', 'تمت إضافة صورة زيارة المحل بنجاح');
    } catch {
      showStatus('error', 'تعذر تحميل الصورة، تأكد من أن الملف صورة صالحة');
    }
  };

  const handleRemoveStorePhotoFromPreview = (storeId: string, photoId: string) => {
    const targetStore = draft.stores.find((s) => s.id === storeId);
    const currentPhotos = Array.isArray(targetStore?.photos) ? targetStore.photos : [];
    handleUpdateStore(storeId, {
      photos: currentPhotos.filter((p) => p.id !== photoId),
    });
  };

  const isProvinceLocked =
    currentUser?.role === 'sales_manager' && currentUser.province !== 'all';

  return (
    <>
      <div className="no-print space-y-3.5 sm:space-y-5 overflow-x-clip" dir="rtl">
        {/* Top Workspace Header & Saved Reports Switcher */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-300">
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>التوثيق الميداني لمدراء المبيعات</span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
              <span className="text-slate-600 dark:text-slate-400 font-bold tabular-nums">
                {selectedReportId ? 'تقرير محفوظ' : 'مسودة جديدة'} · {draft.province} ·{' '}
                {draft.date}
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-950 dark:text-slate-100 truncate">
              تقرير زيارة مدير المبيعات الميداني
            </h1>
          </div>

          {/* Saved Reports Switcher */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>سجل التقارير المحفوظة ({formatNumber(scopedFieldReports.length, 0)})</span>
              </span>
              {activeSavedReport &&
                currentUser &&
                canDeleteFieldReport(activeSavedReport, currentUser) && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReport(activeSavedReport)}
                    className="min-h-[34px] px-2.5 py-1 text-[11px] font-black text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-200 dark:border-rose-800 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف التقرير المفتوح</span>
                  </button>
                )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full sm:flex-wrap">
              <button
                type="button"
                onClick={handleStartNewReport}
                className={`shrink-0 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 ${
                  selectedReportId === null
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>مسودة جديدة</span>
              </button>

              {scopedFieldReports.map((rep) => {
                const isSelected = selectedReportId === rep.id;
                const canDeleteThis =
                  currentUser && canDeleteFieldReport(rep, currentUser);
                return (
                  <div
                    key={rep.id}
                    className={`shrink-0 inline-flex items-center rounded-xl border text-xs font-bold overflow-hidden ${
                      isSelected ? 'border-indigo-700 dark:border-indigo-500' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedReport(rep.id)}
                      className={`min-h-[40px] px-3 py-1.5 cursor-pointer flex items-center gap-1.5 tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span className="opacity-85 text-[11px]">{rep.date}</span>
                      <span>·</span>
                      <span className="font-black">{rep.province}</span>
                      <span>·</span>
                      <span className="truncate max-w-[130px] sm:max-w-[210px]">
                        {rep.title}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md font-black ${
                          isSelected
                            ? 'bg-indigo-800 text-indigo-100'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatNumber(rep.stores.length, 0)} محل
                      </span>
                    </button>
                    {canDeleteThis && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteReport(rep);
                        }}
                        title="حذف التقرير"
                        aria-label={`حذف التقرير ${rep.title}`}
                        className={`min-h-[40px] px-2.5 flex items-center justify-center cursor-pointer transition-colors border-r ${
                          isSelected
                            ? 'bg-indigo-800 hover:bg-rose-700 text-rose-200 hover:text-white border-indigo-600'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-rose-700 text-rose-600 dark:text-rose-400 hover:text-white border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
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

        {/* 2-Tab Navigation Bar */}
        <div
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 grid grid-cols-2 gap-2"
          role="tablist"
          aria-label="أقسام التقرير الميداني"
        >
          <button
            type="button"
            role="tab"
            aria-selected={reportMainTab === 'overall'}
            onClick={() => setReportMainTab('overall')}
            className={`min-h-[52px] py-2 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              reportMainTab === 'overall'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Building2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <div className="flex flex-col sm:flex-row items-center sm:gap-1.5 leading-tight">
              <span>التقرير الكلي للجولة للمدير</span>
              <span
                className={`text-[10px] sm:text-[11px] font-semibold hidden md:inline ${
                  reportMainTab === 'overall' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                · بيانات الجولة والمحاور والكشف
              </span>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={reportMainTab === 'stores'}
            onClick={() => setReportMainTab('stores')}
            className={`min-h-[52px] py-2 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              reportMainTab === 'stores'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Store className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <div className="flex items-center gap-1.5 leading-tight">
              <span>تقرير كل محل</span>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-lg tabular-nums whitespace-nowrap shrink-0 ${
                  reportMainTab === 'stores'
                    ? 'bg-indigo-800 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {formatNumber(draft.stores.length, 0)} محل
              </span>
            </div>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: التقرير الكلي للجولة للمدير                       */}
        {/* ======================================================== */}
        {reportMainTab === 'overall' && (
          <div className="space-y-4">
            {/* Top Bar of Tab 1 with Edit, Preview & Clear Tour Report Buttons */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-slate-950 dark:text-slate-100 truncate">
                  {draft.title || 'التقرير الكلي للجولة الميدانية'}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                  محافظة {draft.province} · {draft.date} · {formatNumber(draft.stores.length, 0)}{' '}
                  محل
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditingOverall((prev) => !prev)}
                  className={`min-h-[42px] px-3 sm:px-3.5 py-2 text-xs font-black rounded-xl border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    isEditingOverall
                      ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEditingOverall ? 'عرض التقرير' : 'تعديل'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewScope('all');
                    setIsPreviewOpen(true);
                  }}
                  className="min-h-[42px] px-3 sm:px-4 py-2 text-xs font-black bg-indigo-700 hover:bg-indigo-800 text-white border border-indigo-700 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>معاينة التقرير</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmClearDraft(true)}
                  className="col-span-2 sm:col-auto min-h-[42px] px-3 sm:px-3.5 py-2 text-xs font-black bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-600 text-rose-800 dark:text-rose-200 hover:text-white border border-rose-200 dark:border-rose-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>مسح تقرير الجولة الميدانية</span>
                </button>
              </div>
            </div>

            {/* Section 1: Tour Header & Route Info (Logical Starting Point) */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100">
                    1. بيانات رأس التقرير والمسار الميداني للجولة
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    البيانات التعريفية للجولة الميدانية والقطاع وتاريخ التنفيذ
                  </p>
                </div>
              </div>

              {isEditingOverall ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      عنوان التقرير
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                      placeholder="مثال: تقرير الجولة الميدانية — خط القادسية والمركز"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-bold text-slate-950 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المحافظة
                    </label>
                    {isProvinceLocked ? (
                      <div className="min-h-[44px] flex items-center px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-black text-slate-900 dark:text-slate-100">
                        محافظة {draft.province}
                      </div>
                    ) : (
                      <div
                        className="grid grid-cols-3 gap-1.5"
                        role="group"
                        aria-label="اختيار المحافظة"
                      >
                        {PROVINCES.map((prov) => (
                          <button
                            type="button"
                            key={prov}
                            aria-pressed={draft.province === prov}
                            onClick={() => setDraft((p) => ({ ...p, province: prov }))}
                            className={`min-h-[44px] py-2 px-2 rounded-xl border text-xs sm:text-sm font-black transition-colors cursor-pointer ${
                              draft.province === prov
                                ? 'bg-indigo-700 text-white border-indigo-700'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {prov}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      اسم المسار أو المنطقة
                    </label>
                    <input
                      type="text"
                      value={draft.routeName}
                      onChange={(e) => setDraft((p) => ({ ...p, routeName: e.target.value }))}
                      placeholder="مثال: طريق بغداد / حي المعلمين"
                      className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-950 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ الجولة
                    </label>
                    <input
                      type="date"
                      value={draft.date}
                      onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-bold text-slate-950 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      اسم مُعدّ التقرير
                    </label>
                    <input
                      type="text"
                      value={draft.authorName}
                      onChange={(e) => setDraft((p) => ({ ...p, authorName: e.target.value }))}
                      placeholder="مدير المبيعات أو المسؤول"
                      className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-950 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 dark:focus:border-indigo-400 outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <label className="min-h-[38px] inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.useAutoStoreCount}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, useAutoStoreCount: e.target.checked }))
                        }
                        className="w-4 h-4 rounded text-indigo-700"
                      />
                      <span>
                        حساب عدد المحلات المزورة تلقائياً من القائمة (
                        {formatNumber(draft.stores.length, 0)} محل)
                      </span>
                    </label>

                    {!draft.useAutoStoreCount && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          العدد المخصص للمحلات:
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={draft.reportedStoreCount}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              reportedStoreCount: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-24 min-h-[40px] px-2.5 py-1 text-sm font-black text-slate-950 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-center tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="col-span-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">عنوان التقرير</div>
                    <div className="text-sm font-black text-slate-950 dark:text-slate-100 mt-0.5">
                      {draft.title || 'غير محدد'}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">المحافظة</div>
                    <div className="text-sm font-black text-indigo-900 dark:text-indigo-300 mt-0.5">
                      محافظة {draft.province}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      اسم المسار أو المنطقة
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {draft.routeName?.trim() || 'غير محدد'}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3 tabular-nums">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">تاريخ الجولة</div>
                    <div className="text-sm font-black text-slate-950 dark:text-slate-100 mt-0.5">{draft.date}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">اسم مُعدّ التقرير</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {draft.authorName?.trim() || 'غير محدد'}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Section 2: Tour KPIs Summary */}
            <section
              aria-label="ملخص مؤشرات الجولة"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums"
            >
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="h-1 bg-slate-800 dark:bg-slate-500" />
                <div className="p-3.5 sm:p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    إجمالي المحلات المزورة
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-slate-100">
                    {formatNumber(kpis.storesVisitedCount, 0)}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {draft.useAutoStoreCount ? 'ورقة منفصلة لكل محل' : 'رقم مخصص يدوياً'}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="h-1 bg-indigo-700 dark:bg-indigo-500" />
                <div className="p-3.5 sm:p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-300">
                    الطلبات / الفواتير
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-indigo-950 dark:text-indigo-200">
                    {formatNumber(kpis.ordersOrInvoicesCount, 0)}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {formatNumber(totalAvailableItemsAcrossStores, 0)} صنف متوفر مسجل
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="h-1 bg-emerald-700 dark:bg-emerald-500" />
                <div className="p-3.5 sm:p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                    الزبائن المعاد تفعيلهم
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-950 dark:text-emerald-200">
                    {formatNumber(kpis.reactivatedCount, 0)}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    زبائن متوقفون نُشّطوا
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="h-1 bg-amber-600 dark:bg-amber-500" />
                <div className="p-3.5 sm:p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-amber-900 dark:text-amber-300">
                    ملاحظات / منافسة
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-amber-950 dark:text-amber-200">
                    {formatNumber(kpis.issuesOrCompetitionCount, 0)}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {formatNumber(totalUnavailableItemsAcrossStores, 0)} صنف غير متوفر
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3: Manager Strategic Narrative Tour Axes */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100">
                    2. محاور الجولة الكلية للمدير (الملخص الاستراتيجي)
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    النشاطات الإجمالية، التهديدات والمنافسة بالسوق، والتوصيات التنفيذية للإدارة
                  </p>
                </div>
              </div>

              {/* Mobile Segmented Switcher for Strategic Axes */}
              <div className="flex lg:hidden bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setMobileAxisTab('activities')}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-center cursor-pointer flex items-center justify-center gap-1 ${
                    mobileAxisTab === 'activities'
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>النشاطات ({formatNumber(draft.activities.length, 0)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileAxisTab('threats')}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-center cursor-pointer flex items-center justify-center gap-1 ${
                    mobileAxisTab === 'threats'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>التهديدات ({formatNumber(draft.threats.length, 0)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileAxisTab('recommendations')}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-center cursor-pointer flex items-center justify-center gap-1 ${
                    mobileAxisTab === 'recommendations'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                  <span>التوصيات ({formatNumber(draft.recommendations.length, 0)})</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {/* 1. Overall Activities */}
                <div
                  className={`border border-emerald-200 dark:border-emerald-900 rounded-2xl overflow-hidden bg-slate-50/70 dark:bg-slate-800/60 flex-col ${
                    mobileAxisTab === 'activities' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="bg-emerald-700 text-white px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-black">1. النشاطات وإنجازات الجولة</span>
                    <span className="text-[11px] bg-emerald-800 px-2 py-0.5 rounded-lg font-black tabular-nums">
                      {formatNumber(draft.activities.length, 0)}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                    {isEditingOverall && (
                      <div className="space-y-2">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newOverallActivity}
                            onChange={(e) => setNewOverallActivity(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddOverallActivity();
                              }
                            }}
                            placeholder="أدخل نشاطاً أو إنجازاً عاماً بالجولة..."
                            className="flex-1 min-h-[42px] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-emerald-600 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddOverallActivity()}
                            className="min-h-[42px] px-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black cursor-pointer shrink-0 flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            'متابعة توفر الأصناف في رفوف المحلات',
                            'تنظيم عروض خاصة لتنشيط المبيعات',
                            'زيارة ومسح مسار الخط بالكامل',
                            'معالجة مطالبات الزبائن الميدانية',
                          ].map((sugg) => (
                            <button
                              key={sugg}
                              type="button"
                              onClick={() => handleAddOverallActivity(sugg)}
                              className="text-[10.5px] font-bold px-2 py-1 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer transition-colors text-right"
                            >
                              + {sugg}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className={`${isEditingOverall ? 'pt-2.5 border-t border-emerald-200/70 dark:border-emerald-900/70' : ''} min-h-[88px]`}>
                      {draft.activities.length > 0 ? (
                        <ol className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                          {draft.activities.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start justify-between gap-2 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700"
                            >
                              <div className="flex items-start gap-1.5 min-w-0">
                                <span className="font-black text-emerald-800 dark:text-emerald-300 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="break-words leading-relaxed">{item}</span>
                              </div>
                              {isEditingOverall && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOverallActivity(idx)}
                                  title="حذف هذه النقطة"
                                  aria-label={`حذف النقطة ${idx + 1}`}
                                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                          لا توجد نشاطات مسجلة للجولة بعد.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Overall Threats & Competition */}
                <div
                  className={`border border-amber-200 dark:border-amber-900 rounded-2xl overflow-hidden bg-slate-50/70 dark:bg-slate-800/60 flex-col ${
                    mobileAxisTab === 'threats' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="bg-amber-600 text-white px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-black">2. التهديدات والمنافسة بالسوق</span>
                    <span className="text-[11px] bg-amber-700 px-2 py-0.5 rounded-lg font-black tabular-nums">
                      {formatNumber(draft.threats.length, 0)}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                    {isEditingOverall && (
                      <div className="space-y-2">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newOverallThreat}
                            onChange={(e) => setNewOverallThreat(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddOverallThreat();
                              }
                            }}
                            placeholder="أدخل تهديداً أو منافسة مرصودة بالسوق..."
                            className="flex-1 min-h-[42px] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-amber-600 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddOverallThreat()}
                            className="min-h-[42px] px-3.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black cursor-pointer shrink-0 flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            'منافسة سعرية شديدة من علامات تجارية أخرى',
                            'نقص سيولة وضعف حركة الزبائن في السوق',
                            'صعوبة تصريف بعض الأوزان أو الأصناف',
                            'تأخر وصول البضاعة إلى بعض المحلات',
                          ].map((sugg) => (
                            <button
                              key={sugg}
                              type="button"
                              onClick={() => handleAddOverallThreat(sugg)}
                              className="text-[10.5px] font-bold px-2 py-1 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/60 text-amber-950 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-lg cursor-pointer transition-colors text-right"
                            >
                              + {sugg}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className={`${isEditingOverall ? 'pt-2.5 border-t border-amber-200/70 dark:border-amber-900/70' : ''} min-h-[88px]`}>
                      {draft.threats.length > 0 ? (
                        <ol className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                          {draft.threats.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start justify-between gap-2 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700"
                            >
                              <div className="flex items-start gap-1.5 min-w-0">
                                <span className="font-black text-amber-800 dark:text-amber-300 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="break-words leading-relaxed">{item}</span>
                              </div>
                              {isEditingOverall && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOverallThreat(idx)}
                                  title="حذف هذه النقطة"
                                  aria-label={`حذف النقطة ${idx + 1}`}
                                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                          لا توجد تهديدات مسجلة حتى الآن.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. Overall Recommendations */}
                <div
                  className={`border border-indigo-200 dark:border-indigo-900 rounded-2xl overflow-hidden bg-slate-50/70 dark:bg-slate-800/60 flex-col ${
                    mobileAxisTab === 'recommendations' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="bg-indigo-700 text-white px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-black">3. التوصيات التنفيذية للمدير</span>
                    <span className="text-[11px] bg-indigo-800 px-2 py-0.5 rounded-lg font-black tabular-nums">
                      {formatNumber(draft.recommendations.length, 0)}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                    {isEditingOverall && (
                      <div className="space-y-2">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newOverallRecommendation}
                            onChange={(e) => setNewOverallRecommendation(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddOverallRecommendation();
                              }
                            }}
                            placeholder="أدخل توصية تنفيذية للإدارة..."
                            className="flex-1 min-h-[42px] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-indigo-600 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddOverallRecommendation()}
                            className="min-h-[42px] px-3.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black cursor-pointer shrink-0 flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            'تثبيت زيارة أسبوعية منتظمة لمسار الخط',
                            'توفير بضاعة ترويجية ومواد دعاية للمحلات',
                            'مراجعة سياسة الأسعار والخصومات للأوزان الثقيلة',
                            'تكثيف المتابعة مع المندوب لمراقبة تواريخ الصلاحية',
                          ].map((sugg) => (
                            <button
                              key={sugg}
                              type="button"
                              onClick={() => handleAddOverallRecommendation(sugg)}
                              className="text-[10.5px] font-bold px-2 py-1 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-950 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-lg cursor-pointer transition-colors text-right"
                            >
                              + {sugg}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className={`${isEditingOverall ? 'pt-2.5 border-t border-indigo-200/70 dark:border-indigo-900/70' : ''} min-h-[88px]`}>
                      {draft.recommendations.length > 0 ? (
                        <ol className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                          {draft.recommendations.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start justify-between gap-2 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700"
                            >
                              <div className="flex items-start gap-1.5 min-w-0">
                                <span className="font-black text-indigo-800 dark:text-indigo-300 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="break-words leading-relaxed">{item}</span>
                              </div>
                              {isEditingOverall && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOverallRecommendation(idx)}
                                  title="حذف هذه النقطة"
                                  aria-label={`حذف النقطة ${idx + 1}`}
                                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                          لا توجد توصيات مسجلة حتى الآن.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: Consolidated Tour Visited Stores Overview */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100">
                      3. كشف ملخص كافة المحلات المزورة ({formatNumber(draft.stores.length, 0)} محل)
                    </h2>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      اضغط على «فتح المحل» للانتقال المباشر لتحرير ورقته أو إضافة أصنافه
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReportMainTab('stores')}
                  className="min-h-[40px] px-3.5 py-1.5 text-xs font-black bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>إدارة وتعديل تقارير المحلات</span>
                </button>
              </div>

              {draft.stores.length > 0 ? (
                <>
                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2.5 px-3 w-12 text-center">#</th>
                          <th className="py-2.5 px-3">اسم المحل / الزبون</th>
                          <th className="py-2.5 px-3">النوع</th>
                          <th className="py-2.5 px-3">تاريخ الزيارة</th>
                          <th className="py-2.5 px-3 text-center">حالة الزيارة</th>
                          <th className="py-2.5 px-3 text-center">الأصناف (متوفر / نقص)</th>
                          <th className="py-2.5 px-3 text-center">الصور</th>
                          <th className="py-2.5 px-3">الملاحظة</th>
                          <th className="py-2.5 px-3 text-center w-32">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {draft.stores.map((st, idx) => {
                          const availCount = st.availableItems?.length || 0;
                          const unavailCount = st.unavailableItems?.length || 0;
                          const photosCount = st.photos?.length || 0;
                          return (
                            <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                              <td className="py-2.5 px-3 text-center font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                #{formatNumber(idx + 1, 0)}
                              </td>
                              <td className="py-2.5 px-3 font-black text-slate-950 dark:text-slate-100">
                                <div>{st.storeName}</div>
                                {st.ownerName && (
                                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    المسؤول: {st.ownerName}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300">
                                {st.storeType || 'مفرد'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                                {st.visitDate || draft.date}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <div className="flex items-center justify-center gap-1 flex-wrap">
                                  {st.hasOrderOrInvoice && (
                                    <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 text-[10.5px] font-bold rounded">
                                      طلب ✓
                                    </span>
                                  )}
                                  {st.isReactivated && (
                                    <span className="px-1.5 py-0.5 bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 text-[10.5px] font-bold rounded">
                                      مُنشّط ★
                                    </span>
                                  )}
                                  {st.hasReturnsOrCompetition && (
                                    <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 text-[10.5px] font-bold rounded">
                                      منافسة !
                                    </span>
                                  )}
                                  {!st.hasOrderOrInvoice &&
                                    !st.isReactivated &&
                                    !st.hasReturnsOrCompetition && (
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">اعتيادية</span>
                                    )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center tabular-nums font-bold">
                                <span className="text-emerald-800 dark:text-emerald-300">
                                  {formatNumber(availCount, 0)} متوفر
                                </span>
                                <span className="text-slate-300 dark:text-slate-600 mx-1">/</span>
                                <span className="text-rose-700 dark:text-rose-300">
                                  {formatNumber(unavailCount, 0)} نقص
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center tabular-nums font-bold text-slate-700 dark:text-slate-300">
                                {photosCount > 0 ? `${formatNumber(photosCount, 0)} صور` : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-xs truncate text-[11px]">
                                {st.note?.trim() || '-'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveStoreId(st.id);
                                    setReportMainTab('stores');
                                  }}
                                  className="min-h-[34px] px-3 py-1 text-xs font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                                >
                                  <span>فتح المحل</span>
                                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards View */}
                  <div className="md:hidden space-y-2.5">
                    {draft.stores.map((st, idx) => {
                      const availCount = st.availableItems?.length || 0;
                      const unavailCount = st.unavailableItems?.length || 0;
                      const photosCount = st.photos?.length || 0;
                      return (
                        <div
                          key={st.id}
                          className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 tabular-nums">
                                #{formatNumber(idx + 1, 0)} · {st.storeType || 'مفرد'} ·{' '}
                                {st.visitDate || draft.date}
                              </div>
                              <h3 className="text-sm font-black text-slate-950 dark:text-slate-100 truncate mt-0.5">
                                {st.storeName}
                              </h3>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveStoreId(st.id);
                                setReportMainTab('stores');
                              }}
                              className="min-h-[38px] px-3 py-1.5 text-xs font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <span>فتح المحل</span>
                              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold pt-2 border-t border-slate-200 dark:border-slate-700 tabular-nums">
                            {st.hasOrderOrInvoice && (
                              <span className="text-emerald-800 dark:text-emerald-300">✓ طلب/فاتورة</span>
                            )}
                            {st.isReactivated && (
                              <span className="text-indigo-800 dark:text-indigo-300">★ معاد تفعيله</span>
                            )}
                            {st.hasReturnsOrCompetition && (
                              <span className="text-amber-800 dark:text-amber-300">! مرتجع/منافسة</span>
                            )}
                            <span className="text-slate-700 dark:text-slate-300">
                              متوفر {formatNumber(availCount, 0)} / نقص{' '}
                              {formatNumber(unavailCount, 0)}
                            </span>
                            {photosCount > 0 && (
                              <span className="text-slate-600 dark:text-slate-400">
                                · {formatNumber(photosCount, 0)} صور
                              </span>
                            )}
                          </div>

                          {st.note?.trim() && (
                            <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 rounded-lg">
                              <strong className="text-slate-900 dark:text-slate-100">ملاحظة: </strong>
                              {st.note.trim()}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="py-8 px-4 text-center text-xs font-bold text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl space-y-3">
                  <p>لم يتم تسجيل أي محل في هذه الجولة الميدانية بعد.</p>
                  <button
                    type="button"
                    onClick={() => setReportMainTab('stores')}
                    className="min-h-[42px] px-4 py-2 text-xs font-black bg-indigo-700 text-white rounded-xl hover:bg-indigo-800 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>الانتقال لتبويب تقارير المحلات وإضافة أول محل</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: تقرير كل محل (Per-Store Standalone Reports)        */}
        {/* ======================================================== */}
        {reportMainTab === 'stores' && (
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
                    onClick={() => setShowAddStoreForm((prev) => !prev)}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-black bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>{showAddStoreForm ? 'إخفاء إضافة محل' : 'إضافة محل جديد'}</span>
                  </button>
                )}
              </div>

              {/* Add New Store Bar (Always shown if 0 stores, or toggled when stores exist) */}
              {(draft.stores.length === 0 || showAddStoreForm) && (
                <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 sm:p-4 space-y-3">
                  <div className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    <span>إضافة محل جديد لتقرير الجولة</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                    <div className="col-span-2 sm:col-span-5">
                      <input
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
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-black bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>إضافة محل</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <label className="min-h-[32px] inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newStoreOrder}
                        onChange={(e) => setNewStoreOrder(e.target.checked)}
                        className="w-4 h-4 rounded text-indigo-700"
                      />
                      <span>تم تحصيل طلب / فاتورة</span>
                    </label>
                    <label className="min-h-[32px] inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newStoreReactivated}
                        onChange={(e) => setNewStoreReactivated(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-700"
                      />
                      <span>زبون معاد تفعيله</span>
                    </label>
                    <label className="min-h-[32px] inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newStoreIssue}
                        onChange={(e) => setNewStoreIssue(e.target.checked)}
                        className="w-4 h-4 rounded text-amber-600"
                      />
                      <span>رُصدت مرتجعات أو منافسة</span>
                    </label>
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
                    />
                  ) : (
                    (() => {
                      const avail = activeStore.availableItems || [];
                      const unavail = activeStore.unavailableItems || [];
                      const availQty = avail.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
                      const availWeight = avail.reduce(
                        (sum, i) => sum + (Number(i.totalWeightKg) || 0),
                        0
                      );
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
                                {activeStore.ownerName && (
                                  <>
                                    <span>·</span>
                                    <span>المسؤول: {activeStore.ownerName}</span>
                                  </>
                                )}
                                {activeStore.phone && (
                                  <>
                                    <span>·</span>
                                    <span dir="ltr">{activeStore.phone}</span>
                                  </>
                                )}
                              </div>
                              <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-slate-100">
                                تقرير المحل: {activeStore.storeName}
                              </h3>
                              {activeStore.note?.trim() && (
                                <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                                  ملاحظة: {activeStore.note.trim()}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black shrink-0">
                              {activeStore.hasOrderOrInvoice && (
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200">
                                  ✓ طلب / فاتورة
                                </span>
                              )}
                              {activeStore.isReactivated && (
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200">
                                  ★ معاد تفعيله
                                </span>
                              )}
                              {activeStore.hasReturnsOrCompetition && (
                                <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200">
                                  ! مرتجع / منافسة
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Store Summary Metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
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
                                إجمالي القطع والوزن
                              </div>
                              <div className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100 mt-0.5">
                                {formatNumber(availQty, 0)} قطعة · {formatWeight(availWeight).text}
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
                                      <th className="py-2 px-2.5 font-black">#</th>
                                      <th className="py-2 px-2.5 font-black">الصنف</th>
                                      <th className="py-2 px-2.5 font-black">المنتج</th>
                                      <th className="py-2 px-2.5 font-black text-center">القطع</th>
                                      <th className="py-2 px-2.5 font-black text-center">
                                        الوزن الكلي
                                      </th>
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
                                        <td className="py-2 px-2.5 text-center font-black text-indigo-800 dark:text-indigo-300">
                                          {formatNumber(item.qty, 0)}
                                        </td>
                                        <td className="py-2 px-2.5 text-center font-bold text-slate-900 dark:text-slate-200">
                                          {formatNumber(item.totalWeightKg, 2)} كغم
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
        )}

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
                    {previewScope === 'current' && activeStore
                      ? `معاينة التقرير الحالي للمحل: ${activeStore.storeName} (PDF / A4)`
                      : 'معاينة التقرير النهائي للطباعة والتصدير (PDF / A4)'}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    {previewScope === 'current' && activeStore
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
                disabled={isExportingPdf}
                onClick={async () => {
                  if (!previewCaptureRef.current) return;
                  setIsExportingPdf(true);
                  try {
                    const safeName =
                      previewScope === 'current' && activeStore
                        ? activeStore.storeName.replace(/[\\/:*?"<>|]/g, '_')
                        : draft.province.replace(/[\\/:*?"<>|]/g, '_');
                    const pdfFilename =
                      previewScope === 'current' && activeStore
                        ? `تقرير_محل_${safeName}_${draft.date}.pdf`
                        : `تقرير_ميداني_${safeName}_${draft.date}.pdf`;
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

          <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-5 bg-slate-200/80 dark:bg-slate-950">
            <PrintableFieldVisitReport
              report={modalReportObject}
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

      {/* Clear Field Tour Report Confirmation Modal */}
      {confirmClearDraft && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black">تأكيد مسح تقرير الجولة الميدانية</h3>
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeSavedReport ? (
                <>
                  <p>
                    هل أنت متأكد من مسح تقرير الجولة الميدانية الحالية{' '}
                    <strong className="text-slate-950 dark:text-slate-100">
                      "{activeSavedReport.title}"
                    </strong>{' '}
                    وحذفه نهائياً من{' '}
                    <strong className="text-rose-700 dark:text-rose-300">سجل التقارير المحفوظة</strong>؟
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    سيتم حذف هذه النسخة من سجل التقارير المحفوظة وتفريغ النموذج للبدء بتقرير جديد.
                  </p>
                </>
              ) : (
                <p>
                  هل أنت متأكد من مسح كافة بيانات مسودة تقرير الجولة الميدانية الحالية (المسار، المحاور، وكشف المحلات) والبدء بتقرير جديد فارغ؟
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmClearDraft(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleClearFieldTourConfirmed()}
                className="min-h-[44px] px-4 py-2 text-xs font-black bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white rounded-xl cursor-pointer"
              >
                {isDeleting ? 'جاري المسح...' : 'نعم، مسح تقرير الجولة الميدانية'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print-Only Sheet */}
      <PrintableFieldVisitReport
        report={isPreviewOpen ? modalReportObject : previewReportObject}
        orientation={printOrientation}
        mode="print"
      />
    </>
  );
};
