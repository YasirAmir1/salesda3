import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Package,
  PlusCircle,
  Printer,
  Search,
  Store,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Product,
  Province,
  StoreType,
  UnavailableVisitItem,
  VisitItem,
  VisitPhoto,
  VisitRecord,
} from '../types';
import { exportSingleVisitToExcel } from '../utils/exportHelpers';
import { formatNumber, formatWeight } from '../utils/formatters';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { getVisitTotalPhotosCount } from '../utils/visitLogic';
import { resolveCatalogProductMatch } from '../utils/fieldVisitLogic';
import {
  clearSingleVisitDraft,
  formatAutoSaveTime,
  loadSingleVisitDraft,
  saveSingleVisitDraft,
} from '../utils/autoSaveStorage';
import { PrintableVisitReport } from './PrintableVisitReport';
import { VisitPhotoCaptureBox } from './VisitPhotoCaptureBox';

interface Props {
  initialVisit?: VisitRecord | null;
  onVisitSaved?: (savedVisit?: VisitRecord) => void;
  onCancelEdit?: () => void;
}

const COMMON_UNAVAILABLE_REASONS = [
  'نفاد الكمية من المخزن الفرعي للمحل',
  'تأخر وصول التجهيز من الموزع',
  'عدم وجود مساحة كافية في الثلاجة / البراد',
  'عدم طلب الزبون للصنف خلال هذه الفترة',
  'صيانة ثلاجة العرض لدى المحل',
  'صنف جديد لم يُدرج بعد في المحل',
  'انقطاع مؤقت في التجهيز',
];

export const VisitLogger: React.FC<Props> = ({ initialVisit, onVisitSaved, onCancelEdit }) => {
  const {
    currentUser,
    scopedVisits,
    products,
    categories,
    addVisit,
    updateVisit,
    addProduct,
    addCategory,
  } = useApp();

  const isEditing = Boolean(initialVisit);

  // Province locked or selectable
  const defaultProvince: Province =
    currentUser && currentUser.province !== 'all' ? (currentUser.province as Province) : 'تكريت';
  const [province, setProvince] = useState<Province>(defaultProvince);

  useEffect(() => {
    if (currentUser && currentUser.province !== 'all') {
      setProvince(currentUser.province as Province);
    }
  }, [currentUser]);

  // Shop details (No marketArea, No time)
  const [customerName, setCustomerName] = useState(initialVisit?.customerName || '');
  const [ownerName, setOwnerName] = useState(initialVisit?.ownerName || '');
  const [phone, setPhone] = useState(initialVisit?.phone || '');
  const [storeType, setStoreType] = useState<StoreType>(initialVisit?.storeType || 'مفرد'); // جملة، مفرد، مول
  const [date, setDate] = useState(initialVisit?.date || new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState(initialVisit?.notes || '');

  // Available items in this visit
  const [items, setItems] = useState<VisitItem[]>(initialVisit?.items || []);

  // Available item selector + manual entry controls
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<string>('all');
  const [searchProduct, setSearchProduct] = useState('');
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>('');
  const [entryCategory, setEntryCategory] = useState<string>(categories[0] || 'قشطة');
  const [entryProductName, setEntryProductName] = useState<string>('');
  const [entryWeightValue, setEntryWeightValue] = useState<number>(100);
  const [entryWeightUnit, setEntryWeightUnit] = useState<'g' | 'kg'>('g');
  const [entryUnitsPerCarton, setEntryUnitsPerCarton] = useState<number>(24);
  const [inputQty, setInputQty] = useState<number>(10);
  const [itemEntryError, setItemEntryError] = useState<string | null>(null);

  // Unavailable items & reasons in this visit
  const [unavailableItems, setUnavailableItems] = useState<UnavailableVisitItem[]>(initialVisit?.unavailableItems || []);
  const [selectedUnavailableCatalogId, setSelectedUnavailableCatalogId] = useState<string>('');
  const [unavailProductName, setUnavailProductName] = useState<string>('');
  const [unavailReasonSelect, setUnavailReasonSelect] = useState<string>('');
  const [customUnavailReason, setCustomUnavailReason] = useState<string>('');
  const [unavailEntryError, setUnavailEntryError] = useState<string | null>(null);

  // Visit photo documentation (available products, unavailable/competitor products, general visit photos)
  const [availablePhotos, setAvailablePhotos] = useState<VisitPhoto[]>(initialVisit?.availablePhotos || []);
  const [unavailablePhotos, setUnavailablePhotos] = useState<VisitPhoto[]>(initialVisit?.unavailablePhotos || []);
  const [visitPhotos, setVisitPhotos] = useState<VisitPhoto[]>(initialVisit?.visitPhotos || []);

  // Update form fields if initialVisit changes
  useEffect(() => {
    if (initialVisit) {
      setCustomerName(initialVisit.customerName);
      setOwnerName(initialVisit.ownerName || '');
      setPhone(initialVisit.phone || '');
      setStoreType(initialVisit.storeType);
      setProvince(initialVisit.province);
      setDate(initialVisit.date);
      setNotes(initialVisit.notes || '');
      setItems(initialVisit.items || []);
      setUnavailableItems(initialVisit.unavailableItems || []);
      setAvailablePhotos(initialVisit.availablePhotos || []);
      setUnavailablePhotos(initialVisit.unavailablePhotos || []);
      setVisitPhotos(initialVisit.visitPhotos || []);
      setLastSavedVisit(null);
    }
  }, [initialVisit]);

  // Saved visit state & inline validation error
  const [lastSavedVisit, setLastSavedVisit] = useState<VisitRecord | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSavingVisit, setIsSavingVisit] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const pdfCaptureRef = useRef<HTMLDivElement | null>(null);

  // Auto-save state
  const [autoSavedTimestamp, setAutoSavedTimestamp] = useState<number | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [isRestoredFromAutoSave, setIsRestoredFromAutoSave] = useState(false);
  const hasCheckedAutoSaveRef = useRef(false);

  // 1. Restore auto-saved single visit draft from localStorage on mount
  useEffect(() => {
    if (initialVisit || hasCheckedAutoSaveRef.current) return;
    hasCheckedAutoSaveRef.current = true;
    const saved = loadSingleVisitDraft(currentUser?.id);
    if (
      saved &&
      (saved.customerName ||
        saved.items?.length > 0 ||
        saved.notes ||
        saved.unavailableItems?.length > 0)
    ) {
      setCustomerName(saved.customerName || '');
      setOwnerName(saved.ownerName || '');
      setPhone(saved.phone || '');
      if (saved.storeType) setStoreType(saved.storeType);
      if (saved.province) setProvince(saved.province);
      if (saved.date) setDate(saved.date);
      setNotes(saved.notes || '');
      if (Array.isArray(saved.items)) setItems(saved.items);
      if (Array.isArray(saved.unavailableItems)) setUnavailableItems(saved.unavailableItems);
      if (Array.isArray(saved.availablePhotos)) setAvailablePhotos(saved.availablePhotos);
      if (Array.isArray(saved.unavailablePhotos)) setUnavailablePhotos(saved.unavailablePhotos);
      if (Array.isArray(saved.visitPhotos)) setVisitPhotos(saved.visitPhotos);
      setAutoSavedTimestamp(saved.lastSavedTimestamp);
      setIsRestoredFromAutoSave(true);
    }
  }, [initialVisit, currentUser?.id]);

  // 2. Real-time auto-save single visit inputs to localStorage on change
  useEffect(() => {
    if (initialVisit || !hasCheckedAutoSaveRef.current) return;
    const hasAnyContent =
      customerName.trim() ||
      ownerName.trim() ||
      phone.trim() ||
      notes.trim() ||
      items.length > 0 ||
      unavailableItems.length > 0;
    if (!hasAnyContent) return;

    setIsAutoSaving(true);
    const timer = window.setTimeout(() => {
      saveSingleVisitDraft({
        customerName,
        ownerName,
        phone,
        storeType,
        province,
        date,
        notes,
        items,
        unavailableItems,
        availablePhotos,
        unavailablePhotos,
        visitPhotos,
        lastSavedTimestamp: Date.now(),
        userId: currentUser?.id,
      });
      setAutoSavedTimestamp(Date.now());
      setIsAutoSaving(false);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    initialVisit,
    customerName,
    ownerName,
    phone,
    storeType,
    province,
    date,
    notes,
    items,
    unavailableItems,
    availablePhotos,
    unavailablePhotos,
    visitPhotos,
    currentUser?.id,
  ]);

  // Auto-save state
  const [autoSavedTimestamp, setAutoSavedTimestamp] = useState<number | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [isRestoredFromAutoSave, setIsRestoredFromAutoSave] = useState(false);
  const hasCheckedAutoSaveRef = useRef(false);

  // 1. Restore auto-saved single visit draft from localStorage on mount
  useEffect(() => {
    if (initialVisit || hasCheckedAutoSaveRef.current) return;
    hasCheckedAutoSaveRef.current = true;
    const saved = loadSingleVisitDraft(currentUser?.id);
    if (
      saved &&
      (saved.customerName ||
        saved.items?.length > 0 ||
        saved.notes ||
        saved.unavailableItems?.length > 0)
    ) {
      setCustomerName(saved.customerName || '');
      setOwnerName(saved.ownerName || '');
      setPhone(saved.phone || '');
      if (saved.storeType) setStoreType(saved.storeType);
      if (saved.province) setProvince(saved.province);
      if (saved.date) setDate(saved.date);
      setNotes(saved.notes || '');
      if (Array.isArray(saved.items)) setItems(saved.items);
      if (Array.isArray(saved.unavailableItems)) setUnavailableItems(saved.unavailableItems);
      if (Array.isArray(saved.availablePhotos)) setAvailablePhotos(saved.availablePhotos);
      if (Array.isArray(saved.unavailablePhotos)) setUnavailablePhotos(saved.unavailablePhotos);
      if (Array.isArray(saved.visitPhotos)) setVisitPhotos(saved.visitPhotos);
      setAutoSavedTimestamp(saved.lastSavedTimestamp);
      setIsRestoredFromAutoSave(true);
    }
  }, [initialVisit, currentUser?.id]);

  // 2. Real-time auto-save single visit inputs to localStorage on change
  useEffect(() => {
    if (initialVisit || !hasCheckedAutoSaveRef.current) return;
    const hasAnyContent =
      customerName.trim() ||
      ownerName.trim() ||
      phone.trim() ||
      notes.trim() ||
      items.length > 0 ||
      unavailableItems.length > 0;
    if (!hasAnyContent) return;

    setIsAutoSaving(true);
    const timer = window.setTimeout(() => {
      saveSingleVisitDraft({
        customerName,
        ownerName,
        phone,
        storeType,
        province,
        date,
        notes,
        items,
        unavailableItems,
        availablePhotos,
        unavailablePhotos,
        visitPhotos,
        lastSavedTimestamp: Date.now(),
        userId: currentUser?.id,
      });
      setAutoSavedTimestamp(Date.now());
      setIsAutoSaving(false);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    initialVisit,
    customerName,
    ownerName,
    phone,
    storeType,
    province,
    date,
    notes,
    items,
    unavailableItems,
    availablePhotos,
    unavailablePhotos,
    visitPhotos,
    currentUser?.id,
  ]);

  const hasValidShopAndDate =
    customerName.trim().length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Boolean(province) &&
    Boolean(storeType);

  // Previous customers list in this province for quick suggestions
  const suggestedCustomerNames = useMemo(() => {
    const names = new Set<string>();
    scopedVisits.forEach((v) => {
      if (v.customerName) names.add(v.customerName);
    });
    return Array.from(names);
  }, [scopedVisits]);

  // Filtered products list for dropdown
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat =
        catalogCategoryFilter === 'all' || p.category === catalogCategoryFilter;
      const matchSearch =
        !searchProduct ||
        p.name.toLowerCase().includes(searchProduct.toLowerCase()) ||
        (p.code && p.code.includes(searchProduct));
      return matchCat && matchSearch;
    });
  }, [products, catalogCategoryFilter, searchProduct]);

  // Calculate live visit totals
  const totalWeightKg = useMemo(
    () => items.reduce((sum, item) => sum + item.totalWeightKg, 0),
    [items]
  );
  const totalItemsCount = useMemo(
    () => items.reduce((sum, item) => sum + item.qty, 0),
    [items]
  );

  // When selecting a catalog product for Available Items, auto-fill fields (user can still edit them!)
  const handleSelectCatalogProduct = (prodId: string) => {
    setSelectedCatalogId(prodId);
    setItemEntryError(null);
    if (!prodId) return;

    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setEntryCategory(prod.category);
      setEntryProductName(prod.name);
      setEntryWeightValue(prod.unitWeightInput);
      setEntryWeightUnit(prod.weightUnit);
      setEntryUnitsPerCarton(prod.unitsPerCarton || 24);
    }
  };

  // Add an available item (supports both catalog selection AND manual product/category typing)
  const handleInsertAvailableItem = async () => {
    setItemEntryError(null);
    if (!hasValidShopAndDate) {
      setItemEntryError(
        'يرجى إدخال اسم المحل / الزبون وتاريخ الزيارة في القسم (1) أولاً قبل إدراج الأصناف المتوفرة'
      );
      return;
    }

    const trimmedName = entryProductName.trim();
    const trimmedCat = entryCategory.trim() || 'أصناف متنوعة';

    if (!trimmedName) {
      setItemEntryError('يرجى اختيار المنتج من القائمة أو كتابة اسم المنتج يدوياً');
      return;
    }
    if (inputQty < 0) {
      setItemEntryError('يرجى إدخال كمية صحيحة (صفر أو أكثر)');
      return;
    }

    const numericWeight = Number(entryWeightValue) > 0 ? Number(entryWeightValue) : 100;
    const unitWeightKg =
      entryWeightUnit === 'kg' ? numericWeight : numericWeight / 1000;

    // Ensure custom category is available in catalog
    await addCategory(trimmedCat);

    // Match existing catalog product or register custom one cleanly
    let matchedProd: Product | undefined | null = products.find(
      (p) =>
        (selectedCatalogId &&
          p.id === selectedCatalogId &&
          p.name === trimmedName &&
          p.category === trimmedCat) ||
        (p.name.trim() === trimmedName && p.category.trim() === trimmedCat)
    );

    if (!matchedProd) {
      matchedProd = await addProduct({
        name: trimmedName,
        category: trimmedCat,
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

    const existingIndex = items.findIndex(
      (i) =>
        i.productId === matchedProd!.id ||
        (i.productName === trimmedName && i.category === trimmedCat)
    );

    if (existingIndex >= 0) {
      setItems((prev) =>
        prev.map((item, idx) =>
          idx === existingIndex
            ? {
                ...item,
                qty: item.qty + inputQty,
                unitWeightKg,
                totalWeightKg: (item.qty + inputQty) * unitWeightKg,
              }
            : item
        )
      );
    } else {
      const newItem: VisitItem = {
        productId: matchedProd.id,
        productName: trimmedName,
        category: trimmedCat,
        qty: inputQty,
        unitWeightKg,
        totalWeightKg: inputQty * unitWeightKg,
        unitsPerCarton: matchedProd.unitsPerCarton || entryUnitsPerCarton,
      };
      setItems((prev) => [newItem, ...prev]);
    }

    setSelectedCatalogId('');
    setEntryProductName('');
    setInputQty(10);
    setValidationError(null);
  };

  const handleRemoveItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleUpdateItemQty = (productId: string, newQty: number) => {
    if (newQty < 0) return;
    setItems((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? {
              ...item,
              qty: newQty,
              totalWeightKg: newQty * item.unitWeightKg,
            }
          : item
      )
    );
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

  const handleAddUnavailableItem = async () => {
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

    const resolvedCategory = matchedProd?.category || 'أصناف غير متوفرة';

    const newUnavailable: UnavailableVisitItem = {
      productId: matchedProd?.id || `unavail-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      productName: trimmedName || (matchedProd ? matchedProd.name : 'صنف غير متوفر'),
      category: resolvedCategory,
      reason: resolvedReason,
    };

    setUnavailableItems((prev) => [newUnavailable, ...prev]);
    setSelectedUnavailableCatalogId('');
    setUnavailProductName('');
    setUnavailReasonSelect('');
    setCustomUnavailReason('');
    setValidationError(null);
  };

  const handleUpdateUnavailableReason = (idx: number, reason: string) => {
    setUnavailableItems((prev) =>
      prev.map((u, i) => (i === idx ? { ...u, reason } : u))
    );
  };

  const handleRemoveUnavailableItem = (idx: number) => {
    setUnavailableItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Save the entire visit
  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setValidationError(null);

    if (!customerName.trim()) {
      setValidationError('يرجى إدخال اسم المحل أو الزبون');
      return;
    }
    if (items.length === 0 && unavailableItems.length === 0) {
      setValidationError(
        'يرجى تسجيل صنف واحد على الأقل (ضمن الأصناف المتوفرة أو غير المتوفرة)'
      );
      return;
    }

    setIsSavingVisit(true);
    if (initialVisit) {
      const updatedVisit: VisitRecord = {
        ...initialVisit,
        customerName: customerName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        storeType,
        province,
        date,
        items,
        unavailableItems,
        visitPhotos,
        availablePhotos,
        unavailablePhotos,
        totalWeightKg,
        totalItemsCount,
        notes: notes.trim(),
      };
      const result = await updateVisit(updatedVisit);
      setIsSavingVisit(false);
      if (!result.ok) {
        setValidationError(result.error || 'تعذر حفظ تعديلات الزيارة');
        return;
      }
      setLastSavedVisit(updatedVisit);
      clearSingleVisitDraft();
      setAutoSavedTimestamp(null);
      setIsRestoredFromAutoSave(false);
      onVisitSaved?.(updatedVisit);
    } else {
      const newVisit = await addVisit({
        customerName: customerName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        storeType,
        province,
        managerId: currentUser.id,
        managerName: currentUser.name,
        date,
        timestamp: new Date().toISOString(),
        items,
        unavailableItems,
        visitPhotos,
        availablePhotos,
        unavailablePhotos,
        totalWeightKg,
        totalItemsCount,
        notes: notes.trim(),
      });
      setIsSavingVisit(false);

      if (!newVisit) {
        setValidationError('تعذر حفظ الزيارة، يرجى التأكد من الاتصال والمحاولة مرة أخرى');
        return;
      }

      setLastSavedVisit(newVisit);
      clearSingleVisitDraft();
      setAutoSavedTimestamp(null);
      setIsRestoredFromAutoSave(false);
      onVisitSaved?.(newVisit);
    }
  };

  const handleStartNewVisit = () => {
    clearSingleVisitDraft();
    setAutoSavedTimestamp(null);
    setIsRestoredFromAutoSave(false);
    setCustomerName('');
    setOwnerName('');
    setPhone('');
    setStoreType('مفرد');
    setNotes('');
    setItems([]);
    setUnavailableItems([]);
    setAvailablePhotos([]);
    setUnavailablePhotos([]);
    setVisitPhotos([]);
    setValidationError(null);
    setLastSavedVisit(null);
  };

  const handleDiscardSingleVisitDraft = () => {
    handleStartNewVisit();
  };

  const previewWeightKg =
    (entryWeightUnit === 'kg' ? entryWeightValue : entryWeightValue / 1000) *
    inputQty;

  if (!currentUser) return null;

  const canSelectProvince =
    currentUser.role === 'super_admin' || currentUser.role === 'sda_manager';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Shared datalists */}
      <datalist id="available-categories-datalist">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <datalist id="unavailable-reasons-datalist">
        {COMMON_UNAVAILABLE_REASONS.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>

      {/* Title */}
      <div
        className={`${
          lastSavedVisit ? 'no-print ' : ''
        }bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-colors`}
      >
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-400 mb-1">
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>{isEditing ? 'تعديل بيانات زيارة المحل' : 'تسجيل جرد وزيارة المحل الميدانية'}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            {isEditing ? `تعديل زيارة محل (${customerName || 'المحل'})` : 'زيارة الزبون وجرد الأصناف المتوفرة وغير المتوفرة'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 hidden sm:block">
            {isEditing
              ? 'تعديل تفاصيل المحل والأصناف المتوفرة وغير المتوفرة والصور والملاحظات'
              : 'توثيق بيانات المحل وتسجيل الأصناف المتوفرة وعدد قطعها والأصناف غير المتوفرة وأسبابها مع تصدير A4 بصيغتي Excel و PDF'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Live Auto-save status badge */}
          {!isEditing && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all tabular-nums bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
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
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>الحفظ التلقائي مفعّل</span>
                </>
              )}
            </div>
          )}

          <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-slate-400 dark:text-slate-500">مدير المبيعات: </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{currentUser.name}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-300 font-bold">
            قطاع {province}
          </div>
        </div>
      </div>

      {/* Restored draft notice if recovered from localStorage */}
      {isRestoredFromAutoSave && !lastSavedVisit && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-in fade-in">
          <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>تم استعادة مدخلات الزيارة غير المحفوظة تلقائياً من جهازك، يمكنك متابعة الإدخال دون أي فقدان للبيانات!</span>
          </div>
          <button
            type="button"
            onClick={handleDiscardSingleVisitDraft}
            className="px-3 py-1.5 text-xs font-black rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer self-start sm:self-auto shrink-0 transition-colors"
          >
            مسح والبدء بزيارة جديدة
          </button>
        </div>
      )}

      {/* Main Form */}
      <form
        onSubmit={handleSaveVisit}
        noValidate
        className={lastSavedVisit ? 'no-print space-y-4 sm:space-y-6' : 'space-y-4 sm:space-y-6'}
      >
        {/* Section 1: Customer & Visit Info (NO marketArea, NO time) */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 sm:space-y-5 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
              1
            </div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white">بيانات المحل وتاريخ الزيارة</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Customer Name */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم المحل / الزبون <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="اكتب اسم المحل أو الماركت (مثال: أسواق دجلة الحديثة)"
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-base sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-900/50 outline-none transition-all"
                  list="suggested-shops"
                />
                <datalist id="suggested-shops">
                  {suggestedCustomerNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Province: 3 selectable options (not dropdown) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                المحافظة <span className="text-rose-500">*</span>
              </label>
              {canSelectProvince ? (
                <div
                  className="grid grid-cols-3 gap-2"
                  role="group"
                  aria-label="اختيار المحافظة"
                >
                  {(['تكريت', 'الأنبار', 'ديالى'] as const).map((prov) => (
                    <button
                      type="button"
                      key={prov}
                      aria-pressed={province === prov}
                      onClick={() => setProvince(prov)}
                      className={`min-h-[46px] py-2.5 px-2 rounded-xl border text-xs sm:text-sm font-black transition-all cursor-pointer ${
                        province === prov
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="min-h-[46px] flex items-center px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-800 dark:text-slate-200">
                  محافظة {province} (حسب نطاق الحساب)
                </div>
              )}
            </div>

            {/* Store Type: 3 choices strictly (جملة, مفرد, مول) */}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                نوع المحل / النشاط <span className="text-rose-500">*</span>
                <span className="text-slate-400 dark:text-slate-500 font-normal mr-2 hidden sm:inline">(حدد خياراً من الخيارات الثلاثة)</span>
              </label>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {(['جملة', 'مفرد', 'مول'] as const).map((type) => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => setStoreType(type)}
                    className={`min-h-[46px] py-3 px-2 sm:px-4 rounded-xl border text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      storeType === type
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span>{type === 'جملة' ? '📦 جملة' : type === 'مفرد' ? '🏪 مفرد' : '🏢 مول'}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Owner Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                اسم صاحب المحل / المسؤول <span className="text-slate-400 dark:text-slate-500 font-normal">(اختياري)</span>
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="مثال: الحاج أحمد الدوري"
                className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-600"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                رقم الهاتف <span className="text-slate-400 dark:text-slate-500 font-normal">(اختياري)</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07XXXXXXXXX"
                className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none text-left focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-600"
                dir="ltr"
              />
            </div>

            {/* Visit Date Only (NO time) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                تاريخ الزيارة <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-base sm:text-sm font-semibold text-slate-900 dark:text-white outline-none tabular-nums focus:border-indigo-600"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Available Items Inventory Recording (Select OR Type Product & Category) */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 sm:space-y-5 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                2
              </div>
              <div>
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  تسجيل الأصناف المتوفرة عند الزبون
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  اختر المنتج من القائمة أو اكتب اسمه وصنفه يدوياً مع إدخال عدد القطع المتوفرة
                </p>
              </div>
            </div>
          </div>

          {!hasValidShopAndDate && (
            <div
              role="status"
              className="p-3.5 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                يرجى إدخال اسم المحل / الزبون وتاريخ الزيارة في القسم (1) أعلاه أولاً لتفعيل إدراج الأصناف المتوفرة.
              </span>
            </div>
          )}

          {/* Flexible Product Picker + Manual Entry Bar */}
          <fieldset
            disabled={!hasValidShopAndDate}
            className={`p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3.5 transition-opacity ${
              !hasValidShopAndDate ? 'opacity-60' : ''
            }`}
          >
            {/* Row 1: Catalog Filter & Quick Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-700">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  تصفية القائمة حسب الصنف
                </label>
                <select
                  value={catalogCategoryFilter}
                  onChange={(e) => setCatalogCategoryFilter(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="all">كافة الأصناف ({formatNumber(categories.length, 0)})</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  بحث سريع في الكتالوج
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchProduct}
                    onChange={(e) => setSearchProduct(e.target.value)}
                    placeholder="ابحث باسم المنتج أو الكود..."
                    className="w-full min-h-[44px] sm:min-h-[38px] pr-8 pl-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  اختر المنتج من القائمة (أو اكتب بياناته بالأسفل)
                </label>
                <select
                  value={selectedCatalogId}
                  onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="">-- اختيار من الكتالوج (اختياري) --</option>
                  {filteredProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatNumber(p.unitWeightInput, 3)} {p.weightUnit === 'g' ? 'غم' : 'كغم'})
                      {p.code ? ` - كود: ${p.code}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Editable Category, Product Name, Weight & Qty */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
              <div className="col-span-2 sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  صنف المنتج (اختيار أو كتابة)
                </label>
                <input
                  type="text"
                  list="available-categories-datalist"
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value)}
                  placeholder="مثال: قشطة، جبن 1..."
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-600 outline-none"
                />
              </div>

              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المنتج (اختيار أو كتابة) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="visit-catalog-products-suggestions"
                  value={entryProductName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEntryProductName(val);
                    setItemEntryError(null);
                    const matched = resolveCatalogProductMatch(val, products);
                    if (matched) {
                      setSelectedCatalogId(matched.id);
                      setEntryCategory(matched.category);
                      setEntryWeightValue(matched.unitWeightInput);
                      setEntryWeightUnit(matched.weightUnit);
                      setEntryUnitsPerCarton(matched.unitsPerCarton || 24);
                    }
                  }}
                  placeholder="اختر من القائمة أعلاه أو اكتب اسم المنتج هنا..."
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-600 outline-none"
                />
                <datalist id="visit-catalog-products-suggestions">
                  {products.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.category}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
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
                    className="w-full min-h-[44px] sm:min-h-[38px] px-2 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-bold text-slate-900 dark:text-white text-center tabular-nums"
                  />
                  <select
                    value={entryWeightUnit}
                    onChange={(e) => setEntryWeightUnit(e.target.value as 'g' | 'kg')}
                    aria-label="وحدة الوزن"
                    className="min-h-[44px] sm:min-h-[38px] px-1.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-xs sm:text-[11px] font-bold text-slate-700 dark:text-slate-200"
                  >
                    <option value="g">غم</option>
                    <option value="kg">كغم</option>
                  </select>
                </div>
              </div>

              <div className="col-span-1 sm:col-span-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  القطع
                </label>
                <input
                  type="number"
                  min="0"
                  value={inputQty}
                  onChange={(e) => setInputQty(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-2 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-bold text-slate-900 dark:text-white text-center tabular-nums"
                />
              </div>

              <div className="col-span-2 sm:col-span-2 flex items-end">
                <button
                  type="button"
                  onClick={handleInsertAvailableItem}
                  className="w-full min-h-[46px] sm:min-h-[38px] py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl sm:rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>إدراج المتوفر</span>
                </button>
              </div>
            </div>

            {entryProductName.trim() && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900 dark:text-indigo-200 bg-indigo-50/80 dark:bg-indigo-950/60 px-3 py-2 rounded-lg border border-indigo-100 dark:border-indigo-800 tabular-nums">
                <span>
                  المنتج: <strong>{entryProductName}</strong> ({entryCategory || 'أصناف متنوعة'})
                </span>
                <span>
                  إجمالي الوزن المحتسب: <strong>{formatNumber(previewWeightKg, 2)} كغم</strong>
                </span>
              </div>
            )}

            {itemEntryError && (
              <div className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2 rounded-lg flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{itemEntryError}</span>
              </div>
            )}
          </fieldset>

          {/* Available Items List (Mobile Cards + Desktop Table) */}
          {items.length > 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-3 bg-slate-100/70 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  الأصناف المتوفرة المجرودة ({formatNumber(items.length, 0)} صنف مسجل)
                </span>
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="min-h-[36px] px-2 text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                >
                  مسح الكل
                </button>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 tabular-nums">
                {items.map((item, index) => (
                  <div key={item.productId} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          #{formatNumber(index + 1, 0)} · {item.category}
                        </div>
                        <div className="font-black text-sm text-slate-900 dark:text-white mt-0.5">
                          {item.productName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.productId)}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-950/90 rounded-xl transition-colors cursor-pointer shrink-0"
                        title="حذف الصنف المتوفر"
                        aria-label={`حذف ${item.productName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">القطع:</span>
                        <input
                          type="number"
                          min="0"
                          aria-label={`عدد قطع ${item.productName}`}
                          value={item.qty}
                          onChange={(e) =>
                            handleUpdateItemQty(
                              item.productId,
                              parseInt(e.target.value) || 0
                            )
                          }
                          className="w-24 min-h-[42px] px-2 py-1.5 text-center font-black text-indigo-700 dark:text-indigo-300 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm tabular-nums"
                        />
                      </div>

                      <div className="text-left text-xs">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          القطعة: {formatNumber(item.unitWeightKg, 3)} كغم
                        </div>
                        <div className="font-black text-slate-900 dark:text-white">
                          الإجمالي: {formatNumber(item.totalWeightKg, 2)} كغم
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">ت</th>
                      <th className="py-2.5 px-3 font-bold">صنف المنتج</th>
                      <th className="py-2.5 px-3 font-bold">اسم المنتج</th>
                      <th className="py-2.5 px-3 font-bold text-center">عدد القطع المتوفرة</th>
                      <th className="py-2.5 px-3 font-bold text-center">وزن القطعة</th>
                      <th className="py-2.5 px-3 font-bold text-center">إجمالي الوزن (كغم)</th>
                      <th className="py-2.5 px-3 font-bold text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item, index) => (
                      <tr key={item.productId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                        <td className="py-2.5 px-3 text-slate-400 dark:text-slate-500 font-mono text-[11px] tabular-nums">
                          {formatNumber(index + 1, 0)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300">
                          {item.category}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          {item.productName}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min="0"
                            aria-label={`عدد قطع ${item.productName}`}
                            value={item.qty}
                            onChange={(e) =>
                              handleUpdateItemQty(
                                item.productId,
                                parseInt(e.target.value) || 0
                              )
                            }
                            className="w-20 px-2 py-1 text-center font-bold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                          {formatNumber(item.unitWeightKg, 3)} كغم
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatNumber(item.totalWeightKg, 2)} كغم
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.productId)}
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                            title="حذف الصنف المتوفر"
                            aria-label={`حذف ${item.productName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Inventory Totals Bar */}
              <div className="p-3.5 sm:p-4 bg-indigo-50/70 dark:bg-indigo-950/60 border-t border-indigo-100 dark:border-indigo-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 tabular-nums">
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  <div>
                    الأصناف المتوفرة:{' '}
                    <span className="text-indigo-600 dark:text-indigo-400">{formatNumber(items.length, 0)} صنف</span>
                  </div>
                  <div>
                    إجمالي القطع:{' '}
                    <span className="text-indigo-600 dark:text-indigo-400">{formatNumber(totalItemsCount, 0)} قطعة</span>
                  </div>
                </div>

                <div className="text-sm font-black text-indigo-900 dark:text-indigo-200 flex items-center justify-between sm:justify-end gap-2">
                  <span>إجمالي الوزن المتوفر:</span>
                  <span className="text-base px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 shadow-xs">
                    {formatWeight(totalWeightKg).text}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-800/40">
              <Package className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">لم يتم تسجيل أصناف متوفرة بعد</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                اختر المنتج من القائمة أو اكتب اسمه وصنفه أعلاه لإدراجه في جرد المحل
              </div>
            </div>
          )}

          {/* Available Products Photo Documentation */}
          <VisitPhotoCaptureBox
            title="صور الأصناف المتوفرة لدى الزبون"
            subtitle="التقط أو ارفع صوراً للمنتجات الموجودة على الرف أو داخل الثلاجة لحفظها ضمن فقرة المتوفر"
            photos={availablePhotos}
            onChange={setAvailablePhotos}
            defaultCaption="صورة الأصناف المتوفرة على الرف"
            captionPresets={[
              'صورة الأصناف المتوفرة على الرف',
              'ترتيب الثلاجة وحضور الأصناف',
              'كميات المخزن المتوفرة لدى الزبون',
            ]}
            accent="indigo"
            disabled={!hasValidShopAndDate}
            testIdPrefix="available-photos-box"
          />
        </div>

        {/* Section 3: Unavailable Items & Reasons */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-xs space-y-4 sm:space-y-5 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-rose-100 dark:border-rose-900/60">
            <div className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
              3
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                الأصناف غير المتوفرة في المحل وأسباب عدم توفرها
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سجّل المنتجات الناقصة أو غير المتوفرة أثناء الزيارة مع توضيح السبب لتظهر في تقارير Excel و PDF
              </p>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 rounded-xl space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Quick select from catalog */}
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اختر منتجاً غير متوفر من الكتالوج (اختياري)
                </label>
                <select
                  value={selectedUnavailableCatalogId}
                  onChange={(e) => handleSelectUnavailableCatalogProduct(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="">-- اختيار من الكتالوج (اختياري) --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المنتج غير المتوفر <span className="text-slate-400 dark:text-slate-500 font-normal">(اختياري)</span>
                </label>
                <input
                  type="text"
                  value={unavailProductName}
                  onChange={(e) => {
                    setUnavailProductName(e.target.value);
                    setUnavailEntryError(null);
                  }}
                  placeholder="اسم المنتج (اختياري — يمكن الاكتفاء بالسبب)..."
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-rose-500"
                />
              </div>

              <div className="sm:col-span-9 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  السبب الذي جعل الصنف غير متوفر <span className="text-rose-500">*</span>
                </label>
                <select
                  value={unavailReasonSelect}
                  onChange={(e) => {
                    setUnavailReasonSelect(e.target.value);
                    setUnavailEntryError(null);
                  }}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="">-- اختر سبب عدم التوفر من القائمة المنسدلة * --</option>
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
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-rose-500"
                  />
                )}
              </div>

              <div className="sm:col-span-3 flex items-end">
                <button
                  type="button"
                  onClick={handleAddUnavailableItem}
                  className="w-full min-h-[46px] sm:min-h-[38px] py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl sm:rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>إدراج غير متوفر</span>
                </button>
              </div>
            </div>

            {unavailEntryError && (
              <div className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-white dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 px-3 py-2 rounded-lg flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{unavailEntryError}</span>
              </div>
            )}
          </div>

          {unavailableItems.length > 0 ? (
            <div className="border border-rose-200 dark:border-rose-900/70 rounded-xl overflow-hidden">
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900/60 flex items-center justify-between text-xs">
                <span className="font-bold text-rose-900 dark:text-rose-300 tabular-nums">
                  قائمة الأصناف غير المتوفرة ({formatNumber(unavailableItems.length, 0)} صنف)
                </span>
                <button
                  type="button"
                  onClick={() => setUnavailableItems([])}
                  className="min-h-[36px] px-2 text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-200 text-[11px] font-bold cursor-pointer"
                >
                  مسح الكل
                </button>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-rose-100 dark:divide-rose-900/50 bg-white dark:bg-slate-900">
                {unavailableItems.map((u, idx) => (
                  <div key={`${u.productId}-${idx}`} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400">
                          #{formatNumber(idx + 1, 0)}
                        </div>
                        <div className="font-black text-sm text-slate-900 dark:text-white mt-0.5">
                          {u.productName || 'صنف غير متوفر'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveUnavailableItem(idx)}
                        aria-label={`حذف غير متوفر ${u.productName}`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-950/90 rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        سبب عدم التوفر:
                      </label>
                      <input
                        type="text"
                        aria-label={`سبب عدم توفر ${u.productName}`}
                        value={u.reason}
                        onChange={(e) => handleUpdateUnavailableReason(idx, e.target.value)}
                        className="w-full min-h-[42px] px-3 py-1.5 bg-rose-50/40 dark:bg-slate-800 border border-rose-200 dark:border-rose-800 rounded-xl text-sm font-medium text-rose-900 dark:text-rose-200 outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 font-bold w-10">ت</th>
                      <th className="py-2.5 px-3 font-bold">اسم المنتج</th>
                      <th className="py-2.5 px-3 font-bold">سبب عدم التوفر</th>
                      <th className="py-2.5 px-3 font-bold text-center w-16">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40">
                    {unavailableItems.map((u, idx) => (
                      <tr key={`${u.productId}-${idx}`} className="hover:bg-rose-50/30 dark:hover:bg-rose-950/20">
                        <td className="py-2 px-3 text-slate-400 dark:text-slate-500 font-mono text-[11px] tabular-nums">
                          {formatNumber(idx + 1, 0)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                          {u.productName || 'صنف غير متوفر'}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            aria-label={`سبب عدم توفر ${u.productName}`}
                            value={u.reason}
                            onChange={(e) => handleUpdateUnavailableReason(idx, e.target.value)}
                            className="w-full px-2.5 py-1 bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 rounded-lg text-xs font-medium text-rose-900 dark:text-rose-200 outline-none focus:border-rose-500"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveUnavailableItem(idx)}
                            aria-label={`حذف غير متوفر ${u.productName}`}
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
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
            <div className="p-4 text-center border border-dashed border-rose-200 dark:border-rose-900/60 rounded-xl bg-rose-50/20 dark:bg-rose-950/20 text-[11px] text-slate-500 dark:text-slate-400">
              لم تتم إضافة أصناف غير متوفرة حتى الآن (اختياري — أضف أي نواقص مع ذكر السبب عند وجودها)
            </div>
          )}

          {/* Unavailable & Competitor Products Photo Documentation */}
          <VisitPhotoCaptureBox
            title="صور الأصناف غير المتوفرة ومنتجات الشركات المنافسة"
            subtitle="التقط صوراً للأماكن الفارغة أو للمنتجات غير المتوفرة أو منتجات وعروض الشركات المنافسة في المحل"
            photos={unavailablePhotos}
            onChange={setUnavailablePhotos}
            defaultCaption="منتج شركة منافسة / نقص في الرف"
            captionPresets={[
              'فراغ الرف / نقص الصنف',
              'منتج شركة منافسة بديل',
              'عروض وأسعار الشركات المنافسة',
            ]}
            accent="rose"
            testIdPrefix="unavailable-photos-box"
          />
        </div>

        {/* Section 4: General Visit Photos, Notes & Save */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 sm:space-y-5 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
              4
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                صور الزيارة والملاحظات الميدانية وحفظ التقرير
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                وثّق الزيارة بصور عامة لواجهة المحل أو الثلاجة وأضف ملاحظاتك قبل حفظ الزيارة
              </p>
            </div>
          </div>

          <VisitPhotoCaptureBox
            title="صور الزيارة الميدانية (واجهة المحل والموقع)"
            subtitle="التقط صوراً عامة للزيارة مثل واجهة المحل أو البراد العام أو اللقاء مع صاحب المحل"
            photos={visitPhotos}
            onChange={setVisitPhotos}
            defaultCaption="واجهة المحل والزيارة الميدانية"
            captionPresets={[
              'واجهة المحل / الماركت',
              'اللقاء مع صاحب المحل / البائع',
              'الثلاجة العامة للمحل',
            ]}
            accent="emerald"
            testIdPrefix="general-visit-photos-box"
          />

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              ملاحظات مدير المبيعات على الزيارة <span className="text-slate-400 dark:text-slate-500 font-normal">(اختياري)</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="اكتب أي ملاحظات تتعلق بنظافة العرض، حالة الثلاجات، أو متطلبات الزيارة القادمة..."
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-600"
            />
          </div>

          {validationError && (
            <div
              role="alert"
              className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2">
            {onCancelEdit ? (
              <button
                type="button"
                onClick={onCancelEdit}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء التعديل
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartNewVisit}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 sm:bg-transparent sm:dark:bg-transparent rounded-xl cursor-pointer"
              >
                إلغاء وتفريغ الحقول
              </button>
            )}

            <button
              type="submit"
              disabled={isSavingVisit}
              className="w-full sm:w-auto min-h-[48px] px-8 py-3 text-sm font-black text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSavingVisit
                  ? 'جاري حفظ التعديلات...'
                  : isEditing
                  ? 'حفظ تعديلات الزيارة'
                  : 'حفظ الزيارة والجرد الآن'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Success Modal with Immediate A4 PDF & Excel Export */}
      {lastSavedVisit && (
        <>
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 text-right space-y-4 sm:space-y-5">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div className="text-center space-y-1">
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  تم حفظ الزيارة وجرد الزبون بنجاح!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  المحل: <strong className="text-slate-800 dark:text-slate-200">{lastSavedVisit.customerName}</strong> ({lastSavedVisit.storeType}) · المحافظة: {lastSavedVisit.province}
                </p>
              </div>

              {/* Visit Summary Card */}
              <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs space-y-2 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">تاريخ الزيارة:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{lastSavedVisit.date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">مدير المبيعات المسؤول:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{lastSavedVisit.managerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">الأصناف المتوفرة:</span>
                  <span className="font-bold text-indigo-700 dark:text-indigo-400">
                    {formatNumber(lastSavedVisit.items.length, 0)} صنف ({formatNumber(lastSavedVisit.totalItemsCount, 0)} قطعة)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">الأصناف غير المتوفرة:</span>
                  <span className="font-bold text-rose-700 dark:text-rose-400">
                    {formatNumber(lastSavedVisit.unavailableItems?.length || 0, 0)} صنف
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">إجمالي الوزن المتوفر:</span>
                  <span className="font-black text-slate-900 dark:text-white">
                    {formatWeight(lastSavedVisit.totalWeightKg).text}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">الصور الملتقطة والمحفوظة:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {formatNumber(getVisitTotalPhotosCount(lastSavedVisit), 0)} صورة
                  </span>
                </div>
              </div>

              {/* Export Buttons: PDF and Excel A4 */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  تنزيل ومشاركة تقرير الزيارة (A4) لهذا الزبون:
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => exportSingleVisitToExcel(lastSavedVisit)}
                    className="min-h-[46px] py-3 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>تنزيل Excel (A4)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={async () => {
                      if (!pdfCaptureRef.current) return;
                      setIsExportingPdf(true);
                      try {
                        const safeName = lastSavedVisit.customerName.replace(
                          /[\\/:*?"<>|]/g,
                          '_'
                        );
                        await exportElementToA4Pdf(pdfCaptureRef.current, {
                          filename: `تقرير_زيارة_${safeName}_${lastSavedVisit.date}.pdf`,
                          orientation: 'portrait',
                          fitSinglePage: true,
                        });
                      } finally {
                        setIsExportingPdf(false);
                      }
                    }}
                    className="min-h-[46px] py-3 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>
                      {isExportingPdf ? 'جاري تجهيز PDF...' : 'حفظ PDF (A4)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[46px] py-3 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 border border-slate-300 dark:border-slate-700"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>طباعة</span>
                  </button>
                </div>
              </div>

              {/* Next actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleStartNewVisit}
                  className="min-h-[44px] px-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 cursor-pointer"
                >
                  + تسجيل زيارة لزبون آخر
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLastSavedVisit(null);
                    if (onVisitSaved) onVisitSaved();
                  }}
                  className="min-h-[44px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إغلاق والعودة
                </button>
              </div>
            </div>
          </div>

          {/* Offscreen capture node for direct PDF generation */}
          <div
            aria-hidden="true"
            className="no-print fixed -left-[10000px] top-0 pointer-events-none"
          >
            <PrintableVisitReport
              ref={pdfCaptureRef}
              visit={lastSavedVisit}
              mode="capture"
            />
          </div>

          {/* Printable Visit Report Sheet (only visible when printing via browser) */}
          <PrintableVisitReport visit={lastSavedVisit} mode="print" />
        </>
      )}
    </div>
  );
};
