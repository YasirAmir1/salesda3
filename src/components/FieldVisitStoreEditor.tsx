import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Lightbulb,
  Package,
  Plus,
  PlusCircle,
  RotateCcw,
  ShieldAlert,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  FieldVisitMatrixRow,
  FieldVisitPhoto,
  FieldVisitReport,
  FieldVisitStoreColumn,
  MatrixCellStatus,
  Product,
  StoreType,
  UnavailableVisitItem,
  VisitItem,
} from '../types';
import { resizeImageFileToDataUrl } from '../utils/imageResize';
import {
  getMatrixCellKey,
  MATRIX_CELL_META,
  MATRIX_STATUS_ORDER,
} from '../utils/fieldVisitLogic';
import { formatNumber, formatWeight } from '../utils/formatters';
import { PrintableFieldVisitReport } from './PrintableFieldVisitReport';
import { exportElementToA4Pdf } from '../utils/pdfExport';

const STORE_TYPES: StoreType[] = ['جملة', 'مفرد', 'مول'];

const COMMON_UNAVAILABLE_REASONS = [
  'نفاد الكمية من المخزن الفرعي للمحل',
  'تأخر وصول التجهيز من الموزع',
  'عدم وجود مساحة كافية في الثلاجة / البراد',
  'عدم طلب الزبون للصنف خلال هذه الفترة',
  'صيانة ثلاجة العرض لدى المحل',
  'صنف جديد لم يُدرج بعد في المحل',
  'انقطاع مؤقت في التجهيز',
];

interface Props {
  store: FieldVisitStoreColumn;
  storeIndex: number;
  totalStores: number;
  reportDate: string;
  fallbackActivities: string[];
  fallbackThreats: string[];
  fallbackRecommendations: string[];
  products: Product[];
  categories: string[];
  matrixRows: FieldVisitMatrixRow[];
  matrixCells: Record<string, MatrixCellStatus>;
  onUpdateStore: (storeId: string, patch: Partial<FieldVisitStoreColumn>) => void;
  onRemoveStore: (storeId: string) => void;
  onCycleCell: (rowId: string, storeId: string) => void;
  onSetCellStatus: (rowId: string, storeId: string, status: MatrixCellStatus | '') => void;
  onAddProductRow: (name?: string, category?: string) => void;
  onRemoveProductRow: (rowId: string) => void;
  onResetDefaultRows: () => void;
  addCatalogProduct: (product: Omit<Product, 'id' | 'createdAt'>) => Promise<Product | null>;
  addCategory: (category: string) => Promise<void>;
}

export const FieldVisitStoreEditor: React.FC<Props> = ({
  store,
  storeIndex,
  totalStores,
  reportDate,
  fallbackActivities,
  fallbackThreats,
  fallbackRecommendations,
  products,
  categories,
  matrixRows,
  matrixCells,
  onUpdateStore,
  onRemoveStore,
  onCycleCell,
  onSetCellStatus,
  onAddProductRow,
  onRemoveProductRow,
  onResetDefaultRows,
  addCatalogProduct,
  addCategory,
}) => {
  // Per-store narrative inputs
  const [newActivity, setNewActivity] = useState('');
  const [newThreat, setNewThreat] = useState('');
  const [newRecommendation, setNewRecommendation] = useState('');

  // Per-store available item entry state
  const [entryCategory, setEntryCategory] = useState<string>(categories[0] || 'قشطة');
  const [customCategory, setCustomCategory] = useState<string>('');
  const [entryProductName, setEntryProductName] = useState<string>('');
  const [entryWeightValue, setEntryWeightValue] = useState<number>(100);
  const [entryWeightUnit, setEntryWeightUnit] = useState<'g' | 'kg'>('g');
  const [entryUnitsPerCarton, setEntryUnitsPerCarton] = useState<number>(24);
  const [inputQty, setInputQty] = useState<number>(10);
  const [itemEntryError, setItemEntryError] = useState<string | null>(null);

  // Per-store unavailable item entry state
  const [selectedUnavailableCatalogId, setSelectedUnavailableCatalogId] = useState<string>('');
  const [unavailProductName, setUnavailProductName] = useState<string>('');
  const [unavailReasonSelect, setUnavailReasonSelect] = useState<string>('');
  const [customUnavailReason, setCustomUnavailReason] = useState<string>('');
  const [unavailEntryError, setUnavailEntryError] = useState<string | null>(null);

  // Shelf matrix custom row quick add
  const [newRowInput, setNewRowInput] = useState('');
  const [showShelfSection, setShowShelfSection] = useState(false);

  const activities = Array.isArray(store.activities) ? store.activities : fallbackActivities;
  const threats = Array.isArray(store.threats) ? store.threats : fallbackThreats;
  const recommendations = Array.isArray(store.recommendations)
    ? store.recommendations
    : fallbackRecommendations;
  const availableItems = Array.isArray(store.availableItems) ? store.availableItems : [];
  const unavailableItems = Array.isArray(store.unavailableItems) ? store.unavailableItems : [];
  const storePhotos = Array.isArray(store.photos) ? store.photos.slice(0, 5) : [];
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [showStorePreviewModal, setShowStorePreviewModal] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [mobileNarrativeTab, setMobileNarrativeTab] = useState<'activities' | 'threats' | 'recommendations'>('activities');
  const storePreviewRef = useRef<HTMLDivElement | null>(null);

  const handleUploadStorePhotos = async (files: FileList | null, targetSlotIdx?: number) => {
    const selected = Array.from(files || []);
    if (selected.length === 0) return;
    setPhotoError(null);
    setIsUploadingPhotos(true);
    try {
      const nextPhotos = [...storePhotos];
      if (typeof targetSlotIdx === 'number' && selected.length === 1) {
        const dataUrl = await resizeImageFileToDataUrl(selected[0]);
        const newPhoto: FieldVisitPhoto = {
          id: `sph-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
          dataUrl,
          caption: '',
        };
        if (targetSlotIdx < nextPhotos.length) {
          nextPhotos[targetSlotIdx] = newPhoto;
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
      onUpdateStore(store.id, { photos: nextPhotos.slice(0, 5) });
    } catch {
      setPhotoError('تعذر تحميل الصورة، تأكد من اختيار ملف صورة صالح');
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  const handleUpdateStorePhotoCaption = (photoId: string, caption: string) => {
    onUpdateStore(store.id, {
      photos: storePhotos.map((p) => (p.id === photoId ? { ...p, caption } : p)),
    });
  };

  const handleRemoveStorePhoto = (photoId: string) => {
    onUpdateStore(store.id, {
      photos: storePhotos.filter((p) => p.id !== photoId),
    });
  };

  const totalAvailableQty = useMemo(
    () => availableItems.reduce((sum, i) => sum + (Number(i.qty) || 0), 0),
    [availableItems]
  );
  const totalAvailableWeightKg = useMemo(
    () => availableItems.reduce((sum, i) => sum + (Number(i.totalWeightKg) || 0), 0),
    [availableItems]
  );

  const previewWeightKg =
    (entryWeightUnit === 'kg' ? entryWeightValue : entryWeightValue / 1000) * inputQty;

  // Bullet handlers scoped strictly to this store
  const addStoreBullet = (
    field: 'activities' | 'threats' | 'recommendations',
    currentList: string[],
    value: string,
    clearFn: (v: string) => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onUpdateStore(store.id, {
      [field]: [...currentList, trimmed],
    });
    clearFn('');
  };

  const updateStoreBullet = (
    field: 'activities' | 'threats' | 'recommendations',
    currentList: string[],
    index: number,
    value: string
  ) => {
    onUpdateStore(store.id, {
      [field]: currentList.map((item, idx) => (idx === index ? value : item)),
    });
  };

  const removeStoreBullet = (
    field: 'activities' | 'threats' | 'recommendations',
    currentList: string[],
    index: number
  ) => {
    onUpdateStore(store.id, {
      [field]: currentList.filter((_, idx) => idx !== index),
    });
  };

  // Available items handlers
  const handleInsertAvailableItem = async () => {
    setItemEntryError(null);
    const trimmedName = entryProductName.trim();

    if (!trimmedName) {
      setItemEntryError('يرجى كتابة اسم المنتج');
      return;
    }
    if (inputQty < 0) {
      setItemEntryError('يرجى إدخال كمية صحيحة (صفر أو أكثر)');
      return;
    }

    const numericWeight = Number(entryWeightValue) > 0 ? Number(entryWeightValue) : 100;
    const unitWeightKg = entryWeightUnit === 'kg' ? numericWeight : numericWeight / 1000;
    const resolvedCat =
      entryCategory === '__custom__'
        ? customCategory.trim() || 'أصناف متنوعة'
        : entryCategory.trim() || 'أصناف متنوعة';

    await addCategory(resolvedCat);

    let matchedProd: Product | undefined | null = products.find(
      (p) => p.name.trim() === trimmedName && p.category.trim() === resolvedCat
    );

    if (!matchedProd) {
      matchedProd = await addCatalogProduct({
        name: trimmedName,
        category: resolvedCat,
        unitWeightKg,
        unitWeightInput: numericWeight,
        weightUnit: entryWeightUnit,
        unitsPerCarton: entryUnitsPerCarton || 24,
        isCustom: true,
      });
    }

    if (!matchedProd) {
      setItemEntryError('تعذر تسجيل الصنف الجديد في الكتالوج، يرجى المحاولة مرة أخرى');
      return;
    }

    const existingIndex = availableItems.findIndex(
      (i) =>
        i.productId === matchedProd!.id ||
        (i.productName === trimmedName && i.category === resolvedCat)
    );

    let nextItems: VisitItem[];
    if (existingIndex >= 0) {
      nextItems = availableItems.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              qty: item.qty + inputQty,
              unitWeightKg,
              totalWeightKg: (item.qty + inputQty) * unitWeightKg,
            }
          : item
      );
    } else {
      const newItem: VisitItem = {
        productId: matchedProd.id,
        productName: trimmedName,
        category: resolvedCat,
        qty: inputQty,
        unitWeightKg,
        totalWeightKg: inputQty * unitWeightKg,
        unitsPerCarton: matchedProd.unitsPerCarton || entryUnitsPerCarton,
      };
      nextItems = [newItem, ...availableItems];
    }

    onUpdateStore(store.id, { availableItems: nextItems });
    setEntryProductName('');
    setCustomCategory('');
    setInputQty(10);
  };

  const handleUpdateAvailableQty = (productId: string, newQty: number) => {
    if (newQty < 0) return;
    onUpdateStore(store.id, {
      availableItems: availableItems.map((item) =>
        item.productId === productId
          ? { ...item, qty: newQty, totalWeightKg: newQty * item.unitWeightKg }
          : item
      ),
    });
  };

  const handleRemoveAvailableItem = (productId: string) => {
    onUpdateStore(store.id, {
      availableItems: availableItems.filter((i) => i.productId !== productId),
    });
  };

  // Unavailable items handlers
  const handleSelectUnavailableCatalogProduct = (prodId: string) => {
    setSelectedUnavailableCatalogId(prodId);
    setUnavailEntryError(null);
    if (!prodId) return;
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setUnavailProductName(prod.name);
    }
  };

  const handleInsertUnavailableItem = () => {
    setUnavailEntryError(null);
    const trimmedName = unavailProductName.trim();
    const resolvedReason =
      unavailReasonSelect === 'custom'
        ? customUnavailReason.trim()
        : unavailReasonSelect.trim();

    if (!resolvedReason) {
      setUnavailEntryError('يرجى اختيار أو كتابة السبب الذي جعل الصنف غير متوفر');
      return;
    }

    const matchedProd = trimmedName
      ? products.find(
          (p) =>
            (selectedUnavailableCatalogId && p.id === selectedUnavailableCatalogId) ||
            p.name.trim() === trimmedName
        )
      : undefined;

    const newUnavailable: UnavailableVisitItem = {
      productId: matchedProd?.id || `fvr-unavail-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      productName: trimmedName || (matchedProd ? matchedProd.name : 'صنف غير متوفر'),
      category: matchedProd?.category || 'أصناف غير متوفرة',
      reason: resolvedReason,
    };

    onUpdateStore(store.id, {
      unavailableItems: [newUnavailable, ...unavailableItems],
    });
    setSelectedUnavailableCatalogId('');
    setUnavailProductName('');
    setUnavailReasonSelect('');
    setCustomUnavailReason('');
  };

  const handleUpdateUnavailableReason = (idx: number, reason: string) => {
    onUpdateStore(store.id, {
      unavailableItems: unavailableItems.map((u, i) => (i === idx ? { ...u, reason } : u)),
    });
  };

  const handleRemoveUnavailableItem = (idx: number) => {
    onUpdateStore(store.id, {
      unavailableItems: unavailableItems.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="space-y-2 sm:space-y-4">
      {/* Banner identifying this store's standalone report */}
      <div className="bg-slate-900 text-white rounded-2xl p-2 sm:p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs sm:text-sm shrink-0 tabular-nums">
            #{formatNumber(storeIndex + 1, 0)}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-bold text-indigo-300 truncate">
              التقرير ({formatNumber(storeIndex + 1, 0)} / {formatNumber(totalStores, 0)}) — ورقة مستقلة
            </div>
            <h3 className="text-sm sm:text-lg font-black truncate">{store.storeName}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStorePreviewModal(true)}
            className="min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors shadow-xs"
          >
            <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>معاينة التقرير</span>
          </button>

          <button
            type="button"
            onClick={() => onRemoveStore(store.id)}
            className="min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold bg-rose-500/20 hover:bg-rose-600 text-rose-100 border border-rose-400/40 rounded-xl flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>حذف</span>
          </button>
        </div>
      </div>

      {/* 1. بيانات المحل وتاريخ الزيارة */}
      <section className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-4 shadow-xs space-y-2 sm:space-y-3">
        <div className="flex items-center gap-2 pb-1.5 sm:pb-2.5 border-b border-slate-100">
          <Store className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
          <div>
            <h4 className="text-xs sm:text-base font-black text-slate-900">
              أولاً: بيانات المحل وتاريخ الزيارة
            </h4>
            <p className="hidden sm:block text-[11px] text-slate-500">
              بيانات خاصة بهذا المحل فقط وتظهر في أعلى تقريره المنفصل
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
          <div className="col-span-2">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
              اسم المحل / الزبون <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={store.storeName}
              onChange={(e) => onUpdateStore(store.id, { storeName: e.target.value })}
              placeholder="اسم المحل أو الماركت..."
              className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div className="col-span-1">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
              تاريخ الزيارة <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={store.visitDate || reportDate}
              onChange={(e) => onUpdateStore(store.id, { visitDate: e.target.value })}
              className="w-full min-h-[38px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none tabular-nums"
            />
          </div>

          <div className="col-span-1">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">نوع المحل</label>
            <div className="grid grid-cols-3 gap-1">
              {STORE_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onUpdateStore(store.id, { storeType: type })}
                  className={`min-h-[38px] sm:min-h-[44px] px-1 py-1 rounded-xl border text-[11px] sm:text-xs font-bold cursor-pointer transition-all ${
                    (store.storeType || 'مفرد') === type
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="col-span-1">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
              صاحب المحل / المسؤول
            </label>
            <input
              type="text"
              value={store.ownerName || ''}
              onChange={(e) => onUpdateStore(store.id, { ownerName: e.target.value })}
              placeholder="الاسم إن وجد..."
              className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div className="col-span-1">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
            <input
              type="tel"
              dir="ltr"
              value={store.phone || ''}
              onChange={(e) => onUpdateStore(store.id, { phone: e.target.value })}
              placeholder="0770..."
              className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-right tabular-nums"
            />
          </div>

          <div className="col-span-2">
            <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
              ملاحظات عامة للمحل
            </label>
            <input
              type="text"
              value={store.note}
              onChange={(e) => onUpdateStore(store.id, { note: e.target.value })}
              placeholder="فاتورة، مرتجع، منتهي الصلاحية، تفاوض..."
              className="w-full min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        </div>

        {/* Store status flags */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5">
          <button
            type="button"
            onClick={() =>
              onUpdateStore(store.id, { hasOrderOrInvoice: !store.hasOrderOrInvoice })
            }
            className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1 rounded-xl border text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
              store.hasOrderOrInvoice
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            ✓ طلب / فاتورة
          </button>
          <button
            type="button"
            onClick={() => onUpdateStore(store.id, { isReactivated: !store.isReactivated })}
            className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1 rounded-xl border text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
              store.isReactivated
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            ★ إعادة تفعيل
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateStore(store.id, {
                hasReturnsOrCompetition: !store.hasReturnsOrCompetition,
              })
            }
            className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1 rounded-xl border text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
              store.hasReturnsOrCompetition
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            ! مرتجع / منافسة
          </button>
        </div>
      </section>

      {/* 2. المحاور الثلاثة الخاصة بهذا المحل فقط */}
      <section className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-4 shadow-xs space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1 sm:pb-2 border-b border-slate-100">
          <div className="text-xs sm:text-sm font-black text-slate-900">
            ثانياً: محاور التقرير الميداني للمحل ({store.storeName})
          </div>
          <span className="text-[10px] text-slate-400 font-semibold hidden sm:inline">
            ورقة منفصلة لكل محل
          </span>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex lg:hidden bg-slate-100 p-1 rounded-xl gap-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMobileNarrativeTab('activities')}
            className={`flex-1 py-1.5 px-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
              mobileNarrativeTab === 'activities'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">النشاطات ({formatNumber(activities.length, 0)})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNarrativeTab('threats')}
            className={`flex-1 py-1.5 px-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
              mobileNarrativeTab === 'threats'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">التهديدات ({formatNumber(threats.length, 0)})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNarrativeTab('recommendations')}
            className={`flex-1 py-1.5 px-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
              mobileNarrativeTab === 'recommendations'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">التوصيات ({formatNumber(recommendations.length, 0)})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {/* Card 1: ملخص النشاطات وأبرز الإنجازات */}
          <div
            className={`bg-white border border-emerald-200 rounded-2xl p-3 sm:p-4 shadow-xs flex-col gap-2 sm:gap-3 ${
              mobileNarrativeTab === 'activities' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="flex items-center gap-2 border-b border-emerald-100 pb-1.5 sm:pb-2.5">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  1. النشاطات وأبرز الإنجازات
                </h4>
                <p className="hidden sm:block text-[11px] text-slate-500">خاص بمحل: {store.storeName}</p>
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2 flex-1">
              {activities.map((item, idx) => (
                <div key={idx} className="flex items-start gap-1.5 sm:gap-2">
                  <span className="mt-2 w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] sm:text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                    {formatNumber(idx + 1, 0)}
                  </span>
                  <textarea
                    rows={2}
                    value={item}
                    onChange={(e) =>
                      updateStoreBullet('activities', activities, idx, e.target.value)
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeStoreBullet('activities', activities, idx)}
                    title="حذف النقطة"
                    className="mt-1 min-w-[32px] min-h-[32px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {activities.length === 0 && (
                <div className="text-xs text-slate-400 py-2 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  أضف إنجازات ونشاطات هذا المحل أدناه
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pt-1.5 sm:pt-2 border-t border-slate-100">
              <input
                type="text"
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addStoreBullet('activities', activities, newActivity, setNewActivity);
                  }
                }}
                placeholder="أضف إنجازاً أو نشاطاً للمحل..."
                className="flex-1 min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  addStoreBullet('activities', activities, newActivity, setNewActivity)
                }
                className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer shrink-0"
              >
                إضافة
              </button>
            </div>
          </div>

          {/* Card 2: التهديدات والمنافسة في السوق */}
          <div
            className={`bg-white border border-amber-200 rounded-2xl p-3 sm:p-4 shadow-xs flex-col gap-2 sm:gap-3 ${
              mobileNarrativeTab === 'threats' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="flex items-center gap-2 border-b border-amber-100 pb-1.5 sm:pb-2.5">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  2. التهديدات والمنافسة في السوق
                </h4>
                <p className="hidden sm:block text-[11px] text-slate-500">خاص بمحل: {store.storeName}</p>
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2 flex-1">
              {threats.map((item, idx) => (
                <div key={idx} className="flex items-start gap-1.5 sm:gap-2">
                  <span className="mt-2 w-5 h-5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] sm:text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                    {formatNumber(idx + 1, 0)}
                  </span>
                  <textarea
                    rows={2}
                    value={item}
                    onChange={(e) => updateStoreBullet('threats', threats, idx, e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeStoreBullet('threats', threats, idx)}
                    title="حذف النقطة"
                    className="mt-1 min-w-[32px] min-h-[32px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {threats.length === 0 && (
                <div className="text-xs text-slate-400 py-2 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  سجّل التهديدات والمنافسة في هذا المحل أدناه
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pt-1.5 sm:pt-2 border-t border-slate-100">
              <input
                type="text"
                value={newThreat}
                onChange={(e) => setNewThreat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addStoreBullet('threats', threats, newThreat, setNewThreat);
                  }
                }}
                placeholder="أضف تهديداً أو عرض منافس..."
                className="flex-1 min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
              />
              <button
                type="button"
                onClick={() => addStoreBullet('threats', threats, newThreat, setNewThreat)}
                className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl cursor-pointer shrink-0"
              >
                إضافة
              </button>
            </div>
          </div>

          {/* Card 3: التوصيات والمقترحات التنفيذية */}
          <div
            className={`bg-white border border-indigo-200 rounded-2xl p-3 sm:p-4 shadow-xs flex-col gap-2 sm:gap-3 ${
              mobileNarrativeTab === 'recommendations' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="flex items-center gap-2 border-b border-indigo-100 pb-1.5 sm:pb-2.5">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  3. التوصيات والمقترحات التنفيذية
                </h4>
                <p className="hidden sm:block text-[11px] text-slate-500">خاص بمحل: {store.storeName}</p>
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2 flex-1">
              {recommendations.map((item, idx) => (
                <div key={idx} className="flex items-start gap-1.5 sm:gap-2">
                  <span className="mt-2 w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] sm:text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                    {formatNumber(idx + 1, 0)}
                  </span>
                  <textarea
                    rows={2}
                    value={item}
                    onChange={(e) =>
                      updateStoreBullet('recommendations', recommendations, idx, e.target.value)
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeStoreBullet('recommendations', recommendations, idx)}
                    title="حذف النقطة"
                    className="mt-1 min-w-[32px] min-h-[32px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {recommendations.length === 0 && (
                <div className="text-xs text-slate-400 py-2 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  أضف توصيات تنفيذية لهذا المحل أدناه
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pt-1.5 sm:pt-2 border-t border-slate-100">
              <input
                type="text"
                value={newRecommendation}
                onChange={(e) => setNewRecommendation(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addStoreBullet(
                      'recommendations',
                      recommendations,
                      newRecommendation,
                      setNewRecommendation
                    );
                  }
                }}
                placeholder="أضف توصية أو مقترحاً..."
                className="flex-1 min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  addStoreBullet(
                    'recommendations',
                    recommendations,
                    newRecommendation,
                    setNewRecommendation
                  )
                }
                className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl cursor-pointer shrink-0"
              >
                إضافة
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. تسجيل الأصناف المتوفرة عند الزبون */}
      <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 shadow-xs space-y-2.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 pb-2 sm:pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
            <div>
              <h4 className="text-xs sm:text-base font-black text-slate-900">
                ثالثاً: تسجيل الأصناف المتوفرة عند الزبون ({store.storeName})
              </h4>
              <p className="hidden sm:block text-[11px] text-slate-500">
                أدخل اسم الصنف المتوفر ووزن القطعة والعدد ليُدرج في تقرير المحل
              </p>
            </div>
          </div>

          <div className="text-[11px] sm:text-xs font-black text-indigo-900 bg-indigo-50 border border-indigo-200 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl tabular-nums">
            {formatNumber(availableItems.length, 0)} صنف ·{' '}
            {formatNumber(totalAvailableQty, 0)} قطعة ·{' '}
            {formatWeight(totalAvailableWeightKg).text}
          </div>
        </div>

        {/* Entry form for available items */}
        <div className="p-2.5 sm:p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 sm:space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 sm:gap-2.5">
            <div className="col-span-1 sm:col-span-3 space-y-1">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                اختيار الصنف
              </label>
              <select
                value={entryCategory}
                onChange={(e) => setEntryCategory(e.target.value)}
                aria-label="اختيار الصنف"
                className="w-full min-h-[36px] sm:min-h-[42px] px-2 sm:px-2.5 py-1 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-indigo-600"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">صنف آخر (كتابة يدوية)...</option>
              </select>
              {entryCategory === '__custom__' && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="اكتب اسم الصنف..."
                  className="w-full min-h-[36px] px-2.5 py-1 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-indigo-600"
                />
              )}
            </div>

            <div className="col-span-1 sm:col-span-4">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                اسم المنتج <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                list="catalog-products-suggestions"
                value={entryProductName}
                onChange={(e) => {
                  setEntryProductName(e.target.value);
                  setItemEntryError(null);
                  const matched = products.find(
                    (p) => p.name.trim().toLowerCase() === e.target.value.trim().toLowerCase()
                  );
                  if (matched) {
                    if (matched.category && categories.includes(matched.category)) {
                      setEntryCategory(matched.category);
                    }
                    if (matched.unitWeightInput > 0) {
                      setEntryWeightValue(matched.unitWeightInput);
                    }
                    if (matched.weightUnit) {
                      setEntryWeightUnit(matched.weightUnit);
                    }
                  }
                }}
                placeholder="اكتب اسم المنتج أو اختر..."
                className="w-full min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3 py-1 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-indigo-600"
              />
              <datalist id="catalog-products-suggestions">
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.category} - {p.unitWeightInput} {p.weightUnit === 'kg' ? 'كغم' : 'غم'}
                  </option>
                ))}
              </datalist>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                وزن القطعة
              </label>
              <div className="flex gap-1">
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={entryWeightValue}
                  onChange={(e) =>
                    setEntryWeightValue(Math.max(0.001, parseFloat(e.target.value) || 0))
                  }
                  className="w-full min-h-[36px] sm:min-h-[42px] px-1.5 sm:px-2 py-1 bg-white border border-slate-300 rounded-xl text-xs font-bold text-center tabular-nums"
                />
                <select
                  value={entryWeightUnit}
                  onChange={(e) => setEntryWeightUnit(e.target.value as 'g' | 'kg')}
                  aria-label="وحدة الوزن"
                  className="min-h-[36px] sm:min-h-[42px] px-1.5 py-1 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700"
                >
                  <option value="g">غم</option>
                  <option value="kg">كغم</option>
                </select>
              </div>
            </div>

            <div className="col-span-1 sm:col-span-1">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">القطع</label>
              <input
                type="number"
                min="0"
                value={inputQty}
                onChange={(e) => setInputQty(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full min-h-[36px] sm:min-h-[42px] px-2 py-1 bg-white border border-slate-300 rounded-xl text-xs font-bold text-center tabular-nums"
              />
            </div>

            <div className="col-span-2 sm:col-span-2 flex items-end">
              <button
                type="button"
                onClick={handleInsertAvailableItem}
                className="w-full min-h-[38px] sm:min-h-[42px] py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>إدراج المتوفر</span>
              </button>
            </div>
          </div>

          {entryProductName.trim() && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900 bg-indigo-50/80 px-2.5 py-1.5 rounded-lg border border-indigo-100 tabular-nums">
              <span>
                المنتج: <strong>{entryProductName}</strong> (
                {entryCategory === '__custom__'
                  ? customCategory.trim() || 'أصناف متنوعة'
                  : entryCategory}
                )
              </span>
              <span>
                الوزن المحتسب: <strong>{formatNumber(previewWeightKg, 2)} كغم</strong>
              </span>
            </div>
          )}

          {itemEntryError && (
            <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{itemEntryError}</span>
            </div>
          )}
        </div>

        {/* Available items list */}
        {availableItems.length > 0 ? (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 bg-white tabular-nums">
              {availableItems.map((item, idx) => (
                <div key={item.productId} className="p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-bold text-slate-500">
                        #{formatNumber(idx + 1, 0)} · {item.category} ·{' '}
                      </span>
                      <span className="font-black text-xs text-slate-900">{item.productName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAvailableItem(item.productId)}
                      className="w-7 h-7 flex items-center justify-center text-rose-600 bg-rose-50 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-600">القطع:</span>
                      <input
                        type="number"
                        min="0"
                        value={item.qty}
                        onChange={(e) =>
                          handleUpdateAvailableQty(
                            item.productId,
                            Math.max(0, parseInt(e.target.value) || 0)
                          )
                        }
                        className="w-20 min-h-[34px] px-2 py-0.5 text-center font-black text-indigo-700 bg-slate-50 border border-slate-300 rounded-lg text-xs tabular-nums"
                      />
                    </div>
                    <div className="text-left text-xs font-black text-slate-900">
                      {formatNumber(item.totalWeightKg, 2)} كغم
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-bold">ت</th>
                    <th className="py-2 px-3 font-bold">صنف المنتج</th>
                    <th className="py-2 px-3 font-bold">اسم المنتج</th>
                    <th className="py-2 px-3 font-bold text-center">عدد القطع المتوفرة</th>
                    <th className="py-2 px-3 font-bold text-center">وزن القطعة</th>
                    <th className="py-2 px-3 font-bold text-center">إجمالي الوزن (كغم)</th>
                    <th className="py-2 px-3 font-bold text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {availableItems.map((item, idx) => (
                    <tr key={item.productId} className="hover:bg-slate-50/80">
                      <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">
                        {formatNumber(idx + 1, 0)}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-700">{item.category}</td>
                      <td className="py-2 px-3 font-bold text-slate-900">{item.productName}</td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="number"
                          min="0"
                          value={item.qty}
                          onChange={(e) =>
                            handleUpdateAvailableQty(
                              item.productId,
                              Math.max(0, parseInt(e.target.value) || 0)
                            )
                          }
                          className="w-20 px-2 py-1 text-center font-bold text-indigo-700 bg-white border border-slate-300 rounded-lg text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-3 text-center text-slate-600">
                        {formatNumber(item.unitWeightKg, 3)} كغم
                      </td>
                      <td className="py-2 px-3 text-center font-bold text-slate-900">
                        {formatNumber(item.totalWeightKg, 2)} كغم
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveAvailableItem(item.productId)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="حذف الصنف المتوفر"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-5 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 text-xs text-slate-500">
            لم يتم تسجيل أصناف متوفرة لهذا المحل بعد — اختر المنتج أو اكتبه أعلاه لإدراجه.
          </div>
        )}
      </section>

      {/* 4. الأصناف غير المتوفرة في المحل وأسباب عدم توفرها */}
      <section className="bg-white border border-rose-200 rounded-2xl p-3 sm:p-5 shadow-xs space-y-2.5 sm:space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 sm:pb-2.5 border-b border-rose-100">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0" />
            <div className="min-w-0">
              <h4 className="text-xs sm:text-base font-black text-slate-900">
                رابعاً: الأصناف غير المتوفرة وأسبابها ({store.storeName})
              </h4>
              <p className="hidden sm:block text-[11px] text-slate-500">
                سجّل النواقص والأسباب الخاصة بهذا المحل لتظهر في ورقته المنفصلة
              </p>
            </div>
          </div>
          <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[11px] sm:text-xs font-black tabular-nums shrink-0">
            {formatNumber(unavailableItems.length, 0)} صنف
          </span>
        </div>

        <div className="p-2.5 sm:p-3.5 bg-rose-50/50 border border-rose-200/80 rounded-xl space-y-2 sm:space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 sm:gap-2.5">
            <div className="col-span-1 sm:col-span-6">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                منتج من الكتالوج <span className="text-slate-400">(اختياري)</span>
              </label>
              <select
                value={selectedUnavailableCatalogId}
                onChange={(e) => handleSelectUnavailableCatalogProduct(e.target.value)}
                className="w-full min-h-[36px] sm:min-h-[42px] px-2 sm:px-3 py-1 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900"
              >
                <option value="">-- اختياري --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 sm:col-span-6">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                اسم المنتج <span className="text-slate-400">(اختياري)</span>
              </label>
              <input
                type="text"
                value={unavailProductName}
                onChange={(e) => {
                  setUnavailProductName(e.target.value);
                  setUnavailEntryError(null);
                }}
                placeholder="اسم المنتج..."
                className="w-full min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3 py-1 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-rose-500"
              />
            </div>

            <div className="col-span-2 sm:col-span-9 space-y-1.5 sm:space-y-2">
              <label className="block text-[10.5px] sm:text-[11px] font-bold text-slate-700 mb-0.5 sm:mb-1">
                السبب الذي جعل الصنف غير متوفر <span className="text-rose-500">*</span>
              </label>
              <select
                value={unavailReasonSelect}
                onChange={(e) => {
                  setUnavailReasonSelect(e.target.value);
                  setUnavailEntryError(null);
                }}
                className="w-full min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3 py-1 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900"
              >
                <option value="">-- اختر سبب عدم التوفر * --</option>
                {COMMON_UNAVAILABLE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                <option value="custom">أخرى (كتابة سبب مخصص يدوياً)...</option>
              </select>

              {unavailReasonSelect === 'custom' && (
                <input
                  type="text"
                  value={customUnavailReason}
                  onChange={(e) => {
                    setCustomUnavailReason(e.target.value);
                    setUnavailEntryError(null);
                  }}
                  placeholder="اكتب سبب عدم التوفر هنا..."
                  className="w-full min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3 py-1 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-rose-500"
                />
              )}
            </div>

            <div className="col-span-2 sm:col-span-3 flex items-end">
              <button
                type="button"
                onClick={handleInsertUnavailableItem}
                className="w-full min-h-[38px] sm:min-h-[42px] py-1.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>إدراج غير متوفر</span>
              </button>
            </div>
          </div>

          {unavailEntryError && (
            <div className="text-xs font-bold text-rose-700 bg-white border border-rose-300 px-3 py-2 rounded-lg flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{unavailEntryError}</span>
            </div>
          )}
        </div>

        {unavailableItems.length > 0 ? (
          <div className="border border-rose-200 rounded-xl overflow-hidden bg-white divide-y divide-rose-100">
            {unavailableItems.map((u, idx) => (
              <div
                key={`${u.productId}-${idx}`}
                className="p-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
              >
                <div className="flex items-center justify-between gap-2 sm:w-56 shrink-0">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-rose-600 ml-1.5 tabular-nums">
                      #{formatNumber(idx + 1, 0)}
                    </span>
                    <span className="text-xs font-black text-slate-900">
                      {u.productName || 'صنف غير متوفر'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveUnavailableItem(idx)}
                    className="sm:hidden p-1.5 text-rose-600 bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <input
                  type="text"
                  value={u.reason}
                  onChange={(e) => handleUpdateUnavailableReason(idx, e.target.value)}
                  className="flex-1 min-h-[38px] px-3 py-1.5 bg-rose-50/40 border border-rose-200 rounded-lg text-xs font-semibold text-rose-900 outline-none focus:border-rose-500"
                />

                <button
                  type="button"
                  onClick={() => handleRemoveUnavailableItem(idx)}
                  className="hidden sm:flex p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer shrink-0"
                  title="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 text-center border border-dashed border-rose-200 rounded-xl bg-rose-50/20 text-xs text-slate-500">
            لا توجد أصناف غير متوفرة مسجلة لهذا المحل حتى الآن.
          </div>
        )}
      </section>

      {/* 5. حالة الأصناف على الرف (اختياري) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-slate-900">
              خامساً: حالة الرف السريعة لأصناف المحل ({store.storeName}) — اختياري
            </h4>
            <p className="text-[11px] text-slate-500">
              تحديد سريع لحالة الأصناف الرئيسية على الرف (✓ متوفر / + تم طلب / ! نقص / × غير متوفر)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowShelfSection((prev) => !prev)}
            className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer shrink-0"
          >
            {showShelfSection ? 'إخفاء حالة الرف' : 'عرض / تعديل حالة الرف (17 صنفاً)'}
          </button>
        </div>

        {showShelfSection && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            {/* Clean Non-Wrapping Status Legend */}
            <div className="flex flex-wrap items-center gap-2">
              {MATRIX_STATUS_ORDER.map((status) => {
                const meta = MATRIX_CELL_META[status];
                return (
                  <span
                    key={status}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 ${meta.badgeClass}`}
                  >
                    <span className="text-xs font-black">{meta.symbol}</span>
                    <span>{meta.shortLabel}</span>
                  </span>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newRowInput}
                onChange={(e) => setNewRowInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newRowInput.trim()) {
                      onAddProductRow(newRowInput.trim(), newRowInput.trim());
                      setNewRowInput('');
                    }
                  }
                }}
                placeholder="إضافة صف صنف مخصص لحالة الرف..."
                className="flex-1 min-w-[200px] min-h-[40px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => {
                  if (newRowInput.trim()) {
                    onAddProductRow(newRowInput.trim(), newRowInput.trim());
                    setNewRowInput('');
                  }
                }}
                className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-slate-800 text-white rounded-xl cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة صف</span>
              </button>
              <button
                type="button"
                onClick={onResetDefaultRows}
                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الافتراضي (17)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {matrixRows.map((row, rIdx) => {
                const status = matrixCells[getMatrixCellKey(row.id, store.id)];
                const meta = status ? MATRIX_CELL_META[status] : null;
                return (
                  <div
                    key={row.id}
                    className="p-2.5 border border-slate-200 rounded-xl bg-slate-50/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-400 tabular-nums shrink-0">
                        {formatNumber(rIdx + 1, 0)}.
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {row.productName}
                      </span>
                      {matrixRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveProductRow(row.id)}
                          title="حذف الصنف"
                          className="p-0.5 text-slate-300 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {status && (
                        <button
                          type="button"
                          onClick={() => onSetCellStatus(row.id, store.id, '')}
                          title="مسح"
                          className="p-1.5 text-slate-400 hover:text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`store-matrix-cell-${row.id}-${store.id}`}
                        onClick={() => onCycleCell(row.id, store.id)}
                        className={`min-h-[34px] min-w-[92px] px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                          meta
                            ? meta.badgeClass
                            : 'bg-white text-slate-500 border-slate-300 hover:border-indigo-400'
                        }`}
                      >
                        <span>{meta ? meta.symbol : '·'}</span>
                        <span>{meta ? meta.shortLabel : 'تحديد'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 6. صور الزيارة للمحل الحالي (5 مربعات) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 shadow-xs space-y-2.5 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 sm:pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
            <div>
              <h4 className="text-xs sm:text-sm font-black text-slate-900">
                سادساً: صور الزيارة للمحل الحالي ({store.storeName})
              </h4>
              <p className="hidden sm:block text-[11px] text-slate-500">
                أضف حتى 5 صور خاصة بزيارة هذا المحل لتظهر أسفل تقريره المستقل
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] sm:text-xs font-black tabular-nums">
              {formatNumber(storePhotos.length, 0)} / 5
            </span>
            {storePhotos.length < 5 && (
              <label className="min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploadingPhotos ? 'جاري الرفع...' : 'رفع صور المحل'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={isUploadingPhotos}
                  onChange={(e) => {
                    void handleUploadStorePhotos(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {photoError && (
          <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{photoError}</span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {[0, 1, 2, 3, 4].map((slotIdx) => {
            const photo = storePhotos[slotIdx];
            if (photo) {
              return (
                <div
                  key={photo.id}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 flex flex-col shadow-xs"
                >
                  <div className="relative h-32 sm:h-40 bg-slate-200 overflow-hidden">
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || `صورة ${slotIdx + 1} - ${store.storeName}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveStorePhoto(photo.id)}
                      title="حذف الصورة"
                      className="absolute top-1.5 left-1.5 w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-900/75 hover:bg-rose-600 text-white rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                    <span className="absolute top-1.5 right-1.5 px-2 py-0.5 bg-slate-900/75 text-white text-[10px] sm:text-[11px] font-bold rounded-md tabular-nums">
                      {formatNumber(slotIdx + 1, 0)}
                    </span>
                  </div>
                  <div className="p-1.5 sm:p-2 bg-white">
                    <input
                      type="text"
                      value={photo.caption}
                      onChange={(e) => handleUpdateStorePhotoCaption(photo.id, e.target.value)}
                      placeholder="وصف مختصر..."
                      className="w-full px-2 py-1 text-[11px] sm:text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              );
            }

            return (
              <label
                key={`empty-slot-${store.id}-${slotIdx}`}
                className="h-36 sm:h-48 border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-indigo-700 cursor-pointer transition-colors p-2 text-center"
              >
                <PlusCircle className="w-5 h-5 sm:w-6 sm:h-6" />
                <span className="text-xs font-bold">
                  صورة {formatNumber(slotIdx + 1, 0)}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={isUploadingPhotos}
                  onChange={(e) => {
                    void handleUploadStorePhotos(e.target.files, slotIdx);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* Store Single Preview Modal */}
      {showStorePreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full my-6 max-h-[92dvh] flex flex-col text-right overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50">
              <div>
                <h3 className="font-black text-base text-slate-900">
                  معاينة تقرير المحل: {store.storeName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تاريخ الزيارة: {store.visitDate || reportDate} · نوع المحل: {store.storeType || 'مفرد'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={async () => {
                    if (!storePreviewRef.current) return;
                    setIsExportingPdf(true);
                    try {
                      await exportElementToA4Pdf(storePreviewRef.current, {
                        filename: `تقرير_محل_${store.storeName.replace(/\s+/g, '_')}_${store.visitDate || reportDate}.pdf`,
                        orientation: 'portrait',
                        fitSinglePage: false,
                        pageSelector: '[data-store-report-page="true"]',
                      });
                    } catch (err: any) {
                      alert(err?.message || 'تعذر تصدير PDF');
                    } finally {
                      setIsExportingPdf(false);
                    }
                  }}
                  className="min-h-[38px] px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingPdf ? 'جاري تصدير PDF...' : 'تحميل PDF (A4)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStorePreviewModal(false)}
                  aria-label="إغلاق معاينة التقرير"
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto bg-slate-100">
              <div className="flex justify-center">
                <PrintableFieldVisitReport
                  ref={storePreviewRef}
                  report={{
                    id: `store-preview-${store.id}`,
                    title: 'تقرير الجولة الميدانية',
                    province: 'تكريت',
                    routeName: '',
                    date: store.visitDate || reportDate,
                    authorId: '',
                    authorName: 'مدير المبيعات',
                    reportedStoreCount: 1,
                    useAutoStoreCount: false,
                    activities: [],
                    threats: [],
                    recommendations: [],
                    stores: [store],
                    matrixRows,
                    matrixCells,
                    photos: [],
                    createdAt: new Date().toISOString() as any,
                    updatedAt: new Date().toISOString() as any,
                  }}
                  mode="preview"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
