import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  MapPin,
  Plus,
  Printer,
  Save,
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
import { exportFieldReportToExcel } from '../utils/exportHelpers';
import {
  canDeleteFieldReport,
  computeFieldVisitKPIs,
  createDefaultMatrixRows,
  createEmptyStoreColumn,
  cycleMatrixCellStatus,
  getMatrixCellKey,
} from '../utils/fieldVisitLogic';
import { formatNumber } from '../utils/formatters';
import { resizeImageFileToDataUrl } from '../utils/imageResize';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { FieldVisitStoreEditor } from './FieldVisitStoreEditor';
import { PrintableFieldVisitReport } from './PrintableFieldVisitReport';

const PROVINCES: Province[] = ['تكريت', 'الأنبار', 'ديالى'];

function createEmptyReportDraft(
  province: Province,
  authorName: string
): Omit<FieldVisitReport, 'id' | 'createdAt' | 'updatedAt' | 'authorId'> {
  const today = new Date().toISOString().split('T')[0];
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

  // Inputs for adding a new store to the report
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreType, setNewStoreType] = useState<StoreType>('مفرد');
  const [newStoreVisitDate, setNewStoreVisitDate] = useState('');
  const [newStoreOrder, setNewStoreOrder] = useState(true);
  const [newStoreReactivated, setNewStoreReactivated] = useState(false);
  const [newStoreIssue, setNewStoreIssue] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState<string>('');

  // UI feedback & modals
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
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
      if (first.stores.length > 0) {
        setActiveStoreId(first.stores[0].id);
      }
    } else if (currentUser) {
      hasAutoLoadedInitialRef.current = true;
      setDraft(createEmptyReportDraft(defaultProvince, currentUser.name));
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
    setStatusMessage(null);
  };

  const handleStartNewReport = () => {
    setSelectedReportId(null);
    setDraft(
      createEmptyReportDraft(defaultProvince, currentUser?.name || 'مدير المبيعات')
    );
    setActiveStoreId('');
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
      const currentPhotos = Array.isArray(targetStore?.photos) ? targetStore.photos.slice(0, 5) : [];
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

  // Export
  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      await exportFieldReportToExcel(previewReportObject);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const isProvinceLocked =
    currentUser?.role === 'sales_manager' && currentUser.province !== 'all';

  return (
    <>
      <div className="no-print space-y-2 sm:space-y-5 overflow-x-clip" dir="rtl">
        {/* Top Action Bar & Saved Reports Selector */}
        <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-4 shadow-xs space-y-2 sm:space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-indigo-700 text-[11px] sm:text-xs font-bold mb-0.5 sm:mb-1">
                <ClipboardCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>نموذج التوثيق والتقارير الميدانية لمدراء المبيعات</span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black text-slate-900">
                تقرير زيارة مدير المبيعات الميداني
              </h1>
              <p className="hidden sm:block text-xs sm:text-sm text-slate-500 mt-0.5">
                لكل محل تقرير مستقل بورقة واحدة (بيانات المحل، النشاطات، التهديدات، التوصيات، الأصناف المتوفرة وغير المتوفرة).
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 sm:flex-initial min-h-[38px] sm:min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 py-1.5 sm:py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>
                  {isSaving
                    ? 'جاري الحفظ...'
                    : selectedReportId
                    ? 'حفظ التعديلات'
                    : 'حفظ التقرير'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleStartNewReport}
                className="min-h-[38px] sm:min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>تقرير جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewScope('all');
                  setIsPreviewOpen(true);
                }}
                className="min-h-[38px] sm:min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden sm:inline">معاينة التقرير كامل</span>
                <span className="sm:hidden">معاينة</span>
              </button>

              <button
                type="button"
                disabled={!activeStore}
                onClick={() => {
                  setPreviewScope('current');
                  setIsPreviewOpen(true);
                }}
                title={
                  activeStore
                    ? `معاينة وحفظ تقرير: ${activeStore.storeName}`
                    : 'أضف محلاً أولاً للمعاينة'
                }
                className="hidden sm:flex min-h-[38px] sm:min-h-[42px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-bold bg-violet-700 hover:bg-violet-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>معاينة التقرير الحالي</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isExportingExcel}
                className="min-h-[38px] sm:min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{isExportingExcel ? 'جاري التصدير...' : 'Excel'}</span>
              </button>
            </div>
          </div>

          {/* Saved Reports Switcher - Horizontal Scroll on Mobile */}
          <div className="pt-2 sm:pt-3 border-t border-slate-100 space-y-1.5 sm:space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-slate-600">
              <FolderOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600" />
              <span>التقارير المحفوظة ({formatNumber(scopedFieldReports.length, 0)}):</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 max-w-full sm:flex-wrap">
              <button
                type="button"
                onClick={handleStartNewReport}
                className={`shrink-0 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  selectedReportId === null
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>مسودة جديدة</span>
              </button>
              {scopedFieldReports.map((rep) => {
                const isSelected = selectedReportId === rep.id;
                return (
                  <div
                    key={rep.id}
                    className={`shrink-0 inline-flex items-center rounded-xl border text-[11px] sm:text-xs font-bold transition-all overflow-hidden ${
                      isSelected
                        ? 'border-indigo-600 shadow-xs'
                        : 'border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedReport(rep.id)}
                      className={`min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1 cursor-pointer flex items-center gap-1.5 tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="opacity-85">{rep.date}</span>
                      <span>·</span>
                      <span className="font-black">{rep.province}</span>
                      <span>·</span>
                      <span className="truncate max-w-[120px] sm:max-w-[200px]">{rep.title}</span>
                    </button>
                    {currentUser?.role === 'super_admin' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteReport(rep);
                        }}
                        title="مسح هذا التقرير (صلاحية الأدمن)"
                        aria-label={`مسح التقرير ${rep.title}`}
                        className={`min-h-[34px] sm:min-h-[36px] px-2 flex items-center justify-center cursor-pointer transition-colors border-r ${
                          isSelected
                            ? 'bg-indigo-700 hover:bg-rose-600 text-rose-200 hover:text-white border-indigo-500'
                            : 'bg-slate-100 hover:bg-rose-600 text-rose-600 hover:text-white border-slate-200'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {activeSavedReport &&
              currentUser &&
              canDeleteFieldReport(activeSavedReport, currentUser) && (
                <div className="pt-1 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReport(activeSavedReport)}
                    className="min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      {currentUser.role === 'super_admin'
                        ? 'مسح التقرير الحالي المعروض (صلاحية الأدمن)'
                        : 'حذف التقرير الحالي المعروض'}
                    </span>
                  </button>
                </div>
              )}
          </div>

          {statusMessage && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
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
        </div>

        {/* 4 Top KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 tabular-nums">
          <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-3.5 shadow-xs">
            <div className="text-[11px] sm:text-xs font-bold text-slate-500">إجمالي المحلات المزورة</div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1">
              {formatNumber(kpis.storesVisitedCount, 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">
              {draft.useAutoStoreCount ? 'ورقة منفصلة لكل محل' : 'رقم مخصص يدوياً'}
            </div>
          </div>

          <div className="bg-white border border-indigo-200 rounded-2xl p-2 sm:p-3.5 shadow-xs">
            <div className="text-[11px] sm:text-xs font-bold text-indigo-700">الطلبات / الفواتير</div>
            <div className="text-xl sm:text-2xl font-black text-indigo-950 mt-0.5 sm:mt-1">
              {formatNumber(kpis.ordersOrInvoicesCount, 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-indigo-600/80 mt-0.5">
              {formatNumber(
                draft.stores.reduce((s, st) => s + (st.availableItems?.length || 0), 0),
                0
              )}{' '}
              صنف متوفر مسجل
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-2xl p-2 sm:p-3.5 shadow-xs">
            <div className="text-[11px] sm:text-xs font-bold text-emerald-700">الزبائن المعاد تفعيلهم</div>
            <div className="text-xl sm:text-2xl font-black text-emerald-950 mt-0.5 sm:mt-1">
              {formatNumber(kpis.reactivatedCount, 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-emerald-600/80 mt-0.5">
              زبائن متوقفون نُشّطوا
            </div>
          </div>

          <div className="bg-white border border-amber-200 rounded-2xl p-2 sm:p-3.5 shadow-xs">
            <div className="text-[11px] sm:text-xs font-bold text-amber-800">ملاحظات / منافسة</div>
            <div className="text-xl sm:text-2xl font-black text-amber-950 mt-0.5 sm:mt-1">
              {formatNumber(kpis.issuesOrCompetitionCount, 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-amber-700/80 mt-0.5">
              {formatNumber(
                draft.stores.reduce((s, st) => s + (st.unavailableItems?.length || 0), 0),
                0
              )}{' '}
              صنف غير متوفر
            </div>
          </div>
        </div>

        {/* Section 1: Report Header & Route Info */}
        <section className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-4 shadow-xs space-y-2 sm:space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-1.5 sm:pb-2.5">
            <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
            <h2 className="text-sm sm:text-base font-black text-slate-900">
              1. بيانات رأس التقرير والمسار الميداني
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
            <div className="col-span-2 lg:col-span-2">
              <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                عنوان التقرير
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="مثال: تقرير الجولة الميدانية — خط القادسية والمركز"
                className="w-full min-h-[38px] sm:min-h-[44px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                المحافظة
              </label>
              {isProvinceLocked ? (
                <div className="min-h-[38px] sm:min-h-[44px] flex items-center px-3 py-1.5 text-xs sm:text-sm bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-800">
                  محافظة {draft.province}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2" role="group" aria-label="اختيار المحافظة">
                  {PROVINCES.map((prov) => (
                    <button
                      type="button"
                      key={prov}
                      aria-pressed={draft.province === prov}
                      onClick={() => setDraft((p) => ({ ...p, province: prov }))}
                      className={`min-h-[38px] sm:min-h-[44px] py-1.5 px-2 rounded-xl border text-xs sm:text-sm font-black transition-all cursor-pointer ${
                        draft.province === prov
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                اسم المسار أو المنطقة
              </label>
              <input
                type="text"
                value={draft.routeName}
                onChange={(e) => setDraft((p) => ({ ...p, routeName: e.target.value }))}
                placeholder="مثال: طريق بغداد / حي المعلمين"
                className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                تاريخ الجولة
              </label>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
                className="w-full min-h-[38px] sm:min-h-[44px] px-2 sm:px-3.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none tabular-nums"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                اسم مُعدّ التقرير
              </label>
              <input
                type="text"
                value={draft.authorName}
                onChange={(e) => setDraft((p) => ({ ...p, authorName: e.target.value }))}
                placeholder="مدير المبيعات أو المسؤول"
                className="w-full min-h-[38px] sm:min-h-[44px] px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div className="col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3 pt-0.5">
              <label className="min-h-[32px] inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.useAutoStoreCount}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, useAutoStoreCount: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>حساب عدد المحلات المزورة تلقائياً من القائمة أدناه</span>
              </label>

              {!draft.useAutoStoreCount && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600">
                    العدد الفعلي للمحلات المزورة:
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
                    className="w-20 min-h-[38px] px-2.5 py-1 text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl text-center tabular-nums"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Individual Store-by-Store Reports */}
        <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 shadow-xs space-y-2.5 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-slate-100 pb-2 sm:pb-3">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  2. تقارير المحلات المنفصلة داخل الجولة ({formatNumber(draft.stores.length, 0)} محل)
                </h2>
                <p className="hidden sm:block text-xs text-slate-500">
                  كل محل يمتلك تقريره الخاص ويُطبع ويُصدّر في ورقة A4 منفصلة عن المحلات الأخرى.
                </p>
              </div>
            </div>
          </div>

          {/* Add New Store Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2.5 sm:p-3.5 space-y-2 sm:space-y-3">
            <div className="text-[11px] sm:text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 shrink-0" />
              <span>إضافة محل جديد لتقرير الجولة (ورقة مستقلة)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 sm:gap-2.5">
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
                  className="w-full min-h-[38px] sm:min-h-[44px] px-3 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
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
                  className="w-full min-h-[38px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none tabular-nums"
                />
              </div>

              <div className="col-span-1 sm:col-span-2">
                <select
                  value={newStoreType}
                  onChange={(e) => setNewStoreType(e.target.value as StoreType)}
                  aria-label="نوع المحل الجديد"
                  className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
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
                  className="w-full min-h-[38px] sm:min-h-[44px] px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>إضافة محل</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600">
              <label className="min-h-[28px] inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStoreOrder}
                  onChange={(e) => setNewStoreOrder(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <span>تم تحصيل طلب / فاتورة</span>
              </label>
              <label className="min-h-[28px] inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStoreReactivated}
                  onChange={(e) => setNewStoreReactivated(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                <span>زبون معاد تفعيله</span>
              </label>
              <label className="min-h-[28px] inline-flex items-center gap-1.5 cursor-pointer">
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

          {/* Store Tabs — sleek horizontal scroll on mobile */}
          {draft.stores.length > 0 ? (
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 max-w-full sm:flex-wrap">
              {draft.stores.map((storeItem, idx) => {
                const isSelected = activeStore?.id === storeItem.id;
                const availCount = storeItem.availableItems?.length || 0;
                const unavailCount = storeItem.unavailableItems?.length || 0;
                return (
                  <button
                    key={storeItem.id}
                    type="button"
                    onClick={() => setActiveStoreId(storeItem.id)}
                    className={`shrink-0 min-h-[36px] sm:min-h-[42px] px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-nums opacity-80 shrink-0">#{formatNumber(idx + 1, 0)}</span>
                      <span className="truncate max-w-[140px] sm:max-w-none">{storeItem.storeName}</span>
                    </div>
                    {(availCount > 0 || unavailCount > 0) && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] sm:text-[10px] tabular-nums shrink-0 ${
                          isSelected
                            ? 'bg-indigo-500 text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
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
            <div className="py-6 px-4 text-center text-xs font-semibold text-slate-500 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl">
              لم تتم إضافة محلات لهذا التقرير بعد — أدخل اسم المحل أعلاه لإعداد تقريره المنفصل.
            </div>
          )}
        </section>

        {/* Active Store Standalone Report Editor */}
        {activeStore && (
          <FieldVisitStoreEditor
            store={activeStore}
            storeIndex={Math.max(
              0,
              draft.stores.findIndex((s) => s.id === activeStore.id)
            )}
            totalStores={draft.stores.length}
            reportDate={draft.date}
            fallbackActivities={draft.activities}
            fallbackThreats={draft.threats}
            fallbackRecommendations={draft.recommendations}
            products={products}
            categories={categories}
            matrixRows={draft.matrixRows}
            matrixCells={draft.matrixCells}
            onUpdateStore={handleUpdateStore}
            onRemoveStore={handleRemoveStore}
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
          />
        )}

        {/* Bottom Save Report Action Bar */}
        <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex-1 min-w-0">
            {statusMessage ? (
              <div
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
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
              <div className="text-xs font-semibold text-slate-600">
                تأكد من مراجعة بيانات المحلات والأصناف والصور قبل حفظ التقرير الحالي.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="min-h-[44px] sm:min-w-[200px] px-5 py-2.5 text-sm font-black bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2 shrink-0"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? 'جاري الحفظ...' : 'حفظ التقرير الحالي'}</span>
          </button>
        </section>
      </div>

      {/* Print / PDF Preview Modal */}
      {isPreviewOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex flex-col"
          dir="rtl"
        >
          <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    {previewScope === 'current' && activeStore
                      ? `معاينة التقرير الحالي للمحل: ${activeStore.storeName} (PDF / A4)`
                      : 'معاينة التقرير النهائي للطباعة والتصدير (PDF / A4)'}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    {previewScope === 'current' && activeStore
                      ? 'يُعرض ويُحفظ هذا المحل وحده فقط في ورقة A4 مستقلة — اضغط حفظ PDF أو طباعة'
                      : 'يُعرض كل محل في ورقة A4 مستقلة — اختر اتجاه الورقة ثم اضغط حفظ PDF أو طباعة'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer shrink-0"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-2 sm:inline-flex flex-1 sm:flex-none rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPrintOrientation('portrait')}
                  className={`min-h-[38px] px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    printOrientation === 'portrait'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  A4 عمودي
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrientation('landscape')}
                  className={`min-h-[38px] px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    printOrientation === 'landscape'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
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
                className="min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-xs cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExportingPdf ? 'جاري التجهيز...' : 'حفظ PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="hidden lg:flex min-h-[42px] items-center gap-1 px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>إغلاق المعاينة</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-5 bg-slate-200/80">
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
          className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black">تأكيد حذف التقرير الميداني</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              هل أنت متأكد من حذف التقرير{' '}
              <strong className="text-slate-900">"{confirmDeleteReport.title}"</strong>{' '}
              بتاريخ <strong className="tabular-nums">{confirmDeleteReport.date}</strong>؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                disabled={isDeleting}
                className="min-h-[44px] px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl cursor-pointer"
              >
                {isDeleting ? 'جاري الحذف...' : 'نعم، حذف التقرير'}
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
