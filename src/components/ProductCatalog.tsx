import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Package,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { formatNumber } from '../utils/formatters';
import { useDebounce } from '../hooks/useDebounce';
import { computeVirtualWindow, paginateItems } from '../utils/performanceUtils';

interface ParsedExcelItem {
  category: string;
  code: string;
  unitsPerCarton: number;
  name: string;
  unitWeightKg: number;
}

export const ProductCatalog: React.FC = () => {
  const {
    products,
    categories,
    addProduct,
    updateProduct,
    deleteProduct,
    addCategory,
    importProducts,
    currentUser,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 200);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const [tableScrollTop, setTableScrollTop] = useState(0);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
  const [isImportExcelModalOpen, setIsImportExcelModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // New product form (NO PRICE)
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0] || 'قشطة');
  const [unitWeightInput, setUnitWeightInput] = useState<number>(250);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'g'>('g');
  const [code, setCode] = useState('');
  const [unitsPerCarton, setUnitsPerCarton] = useState<number>(24);

  // New category form
  const [newCatName, setNewCatName] = useState('');

  // Excel Import & confirmation state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedItems, setParsedItems] = useState<ParsedExcelItem[]>([]);
  const [importStatusMessage, setImportStatusMessage] = useState<string | null>(null);
  const [catalogBanner, setCatalogBanner] = useState<string | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Product | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);

  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    setCategory(categories[0] || 'قشطة');
    setUnitWeightInput(250);
    setWeightUnit('g');
    setCode('');
    setUnitsPerCarton(24);
    setIsAddProductModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setCategory(p.category);
    setUnitWeightInput(p.unitWeightInput);
    setWeightUnit(p.weightUnit);
    setCode(p.code || '');
    setUnitsPerCarton(p.unitsPerCarton || 24);
    setIsAddProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const unitWeightKg = weightUnit === 'g' ? unitWeightInput / 1000 : unitWeightInput;

    if (editingProduct) {
      const res = await updateProduct({
        ...editingProduct,
        name: name.trim(),
        category,
        unitWeightInput,
        unitWeightKg,
        weightUnit,
        code: code.trim() || undefined,
        unitsPerCarton: Number(unitsPerCarton) || 24,
      });
      if (!res.ok) {
        setCatalogBanner(res.error || 'تعذر تحديث بيانات المنتج');
        return;
      }
    } else {
      const created = await addProduct({
        name: name.trim(),
        category,
        unitWeightInput,
        unitWeightKg,
        weightUnit,
        code: code.trim() || undefined,
        unitsPerCarton: Number(unitsPerCarton) || 24,
      });
      if (!created) {
        setCatalogBanner('تعذر إضافة المنتج الجديد');
        return;
      }
    }

    setIsAddProductModalOpen(false);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await addCategory(newCatName.trim());
    setNewCatName('');
    setIsAddCategoryModalOpen(false);
  };

  // Download official Excel template matching user's image exactly (NO PRICES)
  const downloadExcelTemplate = async () => {
    const XLSX = await import('xlsx');
    const templateData = [
      {
        'صنف المنتج': 'قشطة',
        'كود المنتج': '30014880',
        'عدد بالكرتون': 24,
        'اسم المنتج': 'قشطة وردية 90 غم',
        'وزن القطعة الواحدة': 0.09,
      },
      {
        'صنف المنتج': 'قشطة',
        'كود المنتج': '30014876',
        'عدد بالكرتون': 24,
        'اسم المنتج': 'قشطة مربع اصفر 90 غم',
        'وزن القطعة الواحدة': 0.09,
      },
      {
        'صنف المنتج': 'جبن 1',
        'كود المنتج': '30015274',
        'عدد بالكرتون': 24,
        'اسم المنتج': 'جبن مسدمر مثلث 90 غم',
        'وزن القطعة الواحدة': 0.09,
      },
      {
        'صنف المنتج': 'حليب بطل',
        'كود المنتج': '30010990',
        'عدد بالكرتون': 24,
        'اسم المنتج': 'حليب بطل كامل الدسم 1 لتر',
        'وزن القطعة الواحدة': 1.03,
      },
      {
        'صنف المنتج': 'لبن',
        'كود المنتج': '30012010',
        'عدد بالكرتون': 12,
        'اسم المنتج': 'لبن رائب سطل عائلي 2 كغم',
        'وزن القطعة الواحدة': 2.0,
      },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(templateData);
    ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, 'الأصناف_المعتمدة');
    XLSX.writeFile(wb, 'نموذج_استيراد_الاصناف_المعتمد.xlsx');
  };

  // Handle uploading and parsing Excel file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setImportStatusMessage(null);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const XLSX = await import('xlsx');
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawJson = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (rawJson.length <= 1) {
          setImportStatusMessage('الملف فارغ أو لا يحتوي على صفوف بيانات كافية.');
          setIsProcessingFile(false);
          return;
        }

        const headerRow: string[] = rawJson[0] || [];
        let colCategoryIdx = headerRow.findIndex((h) => String(h || '').includes('صنف'));
        let colCodeIdx = headerRow.findIndex((h) => String(h || '').includes('كود'));
        let colCartonIdx = headerRow.findIndex((h) => String(h || '').includes('كرتون'));
        let colNameIdx = headerRow.findIndex((h) => String(h || '').includes('اسم'));
        let colWeightIdx = headerRow.findIndex((h) => String(h || '').includes('وزن'));

        // Default indices if headers not named
        if (colCategoryIdx === -1) colCategoryIdx = 0;
        if (colCodeIdx === -1) colCodeIdx = 1;
        if (colCartonIdx === -1) colCartonIdx = 2;
        if (colNameIdx === -1) colNameIdx = 3;
        if (colWeightIdx === -1) colWeightIdx = 4;

        const parsed: ParsedExcelItem[] = [];

        for (let i = 1; i < rawJson.length; i++) {
          const row = rawJson[i];
          if (!row || row.length === 0) continue;

          const categoryVal = String(row[colCategoryIdx] || '').trim();
          const codeVal = String(row[colCodeIdx] || '').trim();
          const cartonVal = parseInt(String(row[colCartonIdx])) || 24;
          const nameVal = String(row[colNameIdx] || '').trim();
          const weightRaw = parseFloat(String(row[colWeightIdx])) || 0.1;

          if (nameVal) {
            parsed.push({
              category: categoryVal || 'أصناف متنوعة',
              code: codeVal,
              unitsPerCarton: cartonVal,
              name: nameVal,
              unitWeightKg: weightRaw,
            });
          }
        }

        if (parsed.length === 0) {
          setImportStatusMessage('لم يتم العثور على أي منتجات صالحة في الملف.');
        } else {
          setParsedItems(parsed);
          setImportStatusMessage(`تمت قراءة ${parsed.length} صنف بنجاح من ملف الإكسل.`);
        }
      } catch (err: any) {
        setImportStatusMessage(`حدث خطأ أثناء قراءة الملف: ${err.message || 'صيغة غير متوافقة'}`);
      } finally {
        setIsProcessingFile(false);
      }
    };

    reader.readAsBinaryString(file);
  };

  // Confirm and import parsed items into app context
  const handleConfirmImport = async () => {
    if (parsedItems.length === 0) return;

    const newProducts: Product[] = parsedItems.map((item, idx) => {
      const weightInGrams = item.unitWeightKg < 1 ? Math.round(item.unitWeightKg * 1000) : item.unitWeightKg;
      const weightUnit = item.unitWeightKg < 1 ? 'g' : 'kg';

      return {
        id: `prod-imp-${Date.now()}-${idx}`,
        name: item.name,
        category: item.category,
        code: item.code || undefined,
        unitsPerCarton: item.unitsPerCarton || 24,
        unitWeightKg: item.unitWeightKg,
        unitWeightInput: weightInGrams,
        weightUnit,
        createdAt: new Date().toISOString().split('T')[0],
      };
    });

    const res = await importProducts(newProducts);
    if (!res.ok) {
      setImportStatusMessage(res.error || 'تعذر استيراد الأصناف');
      return;
    }
    setParsedItems([]);
    setIsImportExcelModalOpen(false);
    setCatalogBanner(`تم استيراد ${newProducts.length} صنف بنجاح وإضافتها إلى كتالوج المنتجات.`);
  };

  // Export current catalog to Excel (A4)
  const handleExportCatalog = async () => {
    const [XLSX, { finalizeA4WorkbookBytes }] = await Promise.all([
      import('xlsx'),
      import('../utils/excelSheetBuilders'),
    ]);
    const exportData = products.map((p, idx) => ({
      'ت': idx + 1,
      'صنف المنتج': p.category,
      'كود المنتج': p.code || '-',
      'عدد بالكرتون': p.unitsPerCarton || 24,
      'اسم المنتج': p.name,
      'وزن القطعة الواحدة (كغم)': p.unitWeightKg,
      'الوزن المدخل': `${formatNumber(p.unitWeightInput, 3)} ${p.weightUnit === 'g' ? 'غم' : 'كغم'}`,
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!views'] = [{ RTL: true }];
    ws['!margins'] = { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 };
    XLSX.utils.book_append_sheet(wb, ws, 'كتالوج_الأصناف');
    const bytes = await finalizeA4WorkbookBytes(wb, ['landscape']);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `كتالوج_الأصناف_${new Date().toISOString().split('T')[0]}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  useEffect(() => {
    setCurrentPage(1);
    setTableScrollTop(0);
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTop = 0;
    }
  }, [selectedCategory, debouncedSearchQuery, pageSize]);

  const categoryCountsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      map.set(p.category, (map.get(p.category) || 0) + 1);
    }
    return map;
  }, [products]);

  // Filtered products list (debounced & memoized)
  const filteredProducts = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code && p.code.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, debouncedSearchQuery]);

  const paginated = useMemo(
    () => paginateItems(filteredProducts, currentPage, pageSize),
    [filteredProducts, currentPage, pageSize]
  );

  const shouldVirtualizeTable = paginated.items.length > 40;
  const virtualWindow = useMemo(() => {
    if (!shouldVirtualizeTable) {
      return {
        startIndex: 0,
        endIndex: paginated.items.length,
        paddingTop: 0,
        paddingBottom: 0,
        totalHeight: paginated.items.length * 46,
      };
    }
    return computeVirtualWindow({
      totalItems: paginated.items.length,
      itemHeight: 46,
      containerHeight: 560,
      scrollTop: tableScrollTop,
      overscan: 6,
    });
  }, [shouldVirtualizeTable, paginated.items.length, tableScrollTop]);

  const visibleTableRows = useMemo(
    () =>
      shouldVirtualizeTable
        ? paginated.items.slice(virtualWindow.startIndex, virtualWindow.endIndex)
        : paginated.items,
    [shouldVirtualizeTable, paginated.items, virtualWindow.startIndex, virtualWindow.endIndex]
  );

  if (!currentUser) return null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-400 mb-1">
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span>كتالوج المنتجات والأصناف المعتمدة</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
            كتالوج الأصناف والأوزان القياسية (منطقة SDA)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 hidden sm:block">
            إدارة قائمة الأصناف والأوزان بالقطعة والكرتون مع ميزة الرفع والاستيراد المباشر من ملفات Excel
          </p>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {currentUser.role === 'super_admin' && (
            <button
              onClick={() => setIsImportExcelModalOpen(true)}
              className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>استيراد الأصناف من ملف Excel</span>
            </button>
          )}

          <button
            onClick={handleExportCatalog}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>تصدير إكسل</span>
          </button>

          {currentUser.role === 'super_admin' && (
            <>
              <button
                onClick={() => setIsAddCategoryModalOpen(true)}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-transparent dark:border-indigo-800 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-4 h-4 shrink-0" />
                <span>إضافة صنف</span>
              </button>

              <button
                onClick={openAddModal}
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>إضافة منتج يدوي</span>
              </button>
            </>
          )}
        </div>
      </div>

      {catalogBanner && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{catalogBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setCatalogBanner(null)}
            aria-label="إغلاق التنبيه"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Category Filter */}
      <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-bold text-slate-700 dark:text-slate-300">تصفية حسب صنف المنتج:</span>
          <span className="tabular-nums">إجمالي الأصناف: {formatNumber(categories.length, 0)}</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl sm:rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            كافة الأصناف ({formatNumber(products.length, 0)})
          </button>
          {categories.map((cat) => {
            const count = categoryCountsMap.get(cat) || 0;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl sm:rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat} ({formatNumber(count, 0)})
              </button>
            );
          })}
        </div>
      </div>

      {/* Products List (Mobile Cards + Desktop Table, NO PRICES) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs">
          <div className="relative sm:max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم المنتج، الكود، الصنف..."
              className="w-full min-h-[44px] sm:min-h-[38px] pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-bold">
              <span>عرض:</span>
              <select
                aria-label="عدد الأصناف في الصفحة"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="min-h-[34px] px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-slate-100 outline-none cursor-pointer"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={0}>الكل</option>
              </select>
            </label>
            <div className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              عرض {formatNumber(paginated.totalItems === 0 ? 0 : paginated.startIndex + 1, 0)}–
              {formatNumber(paginated.endIndex, 0)} من أصل {formatNumber(filteredProducts.length, 0)} منتج
            </div>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
          {paginated.items.map((p) => (
            <div key={p.id} className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-indigo-800 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded">
                      {p.category}
                    </span>
                    {p.code && (
                      <span className="font-mono text-slate-500 dark:text-slate-400 font-bold" dir="ltr">
                        #{p.code}
                      </span>
                    )}
                  </div>
                  <div className="font-black text-sm text-slate-900 dark:text-slate-100 mt-1">{p.name}</div>
                </div>
                {currentUser.role === 'super_admin' && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditModal(p)}
                      className="min-h-[38px] px-3 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition-colors cursor-pointer"
                    >
                      تعديل
                    </button>
                    <button
                      onClick={() => setConfirmDeleteProduct(p)}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-xl transition-colors cursor-pointer"
                      title="حذف المنتج"
                      aria-label={`حذف المنتج ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                <span>
                  الوزن: <strong className="text-slate-900 dark:text-slate-100">{formatNumber(p.unitWeightInput, 3)} {p.weightUnit === 'g' ? 'غم' : 'كغم'}</strong> ({p.unitWeightKg} كغم)
                </span>
                <span>
                  الكرتون: <strong className="text-indigo-700 dark:text-indigo-400">{formatNumber(p.unitsPerCarton || 24, 0)} قطعة</strong>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table (supports virtualization for large pages / full list) */}
        <div
          ref={tableContainerRef}
          onScroll={
            shouldVirtualizeTable
              ? (e) => setTableScrollTop(e.currentTarget.scrollTop)
              : undefined
          }
          className={`hidden md:block overflow-x-auto ${
            shouldVirtualizeTable ? 'max-h-[580px] overflow-y-auto' : ''
          }`}
        >
          <table className="w-full text-right text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-3 px-3.5 font-bold">صنف المنتج</th>
                <th className="py-3 px-3.5 font-bold">كود المنتج</th>
                <th className="py-3 px-3.5 font-bold text-center">عدد بالكرتون</th>
                <th className="py-3 px-3.5 font-bold">اسم المنتج</th>
                <th className="py-3 px-3.5 font-bold text-center">وزن القطعة الواحدة</th>
                {currentUser.role === 'super_admin' && (
                  <th className="py-3 px-3.5 font-bold text-center">الإجراءات</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {shouldVirtualizeTable && virtualWindow.paddingTop > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={currentUser.role === 'super_admin' ? 6 : 5}
                    style={{ height: `${virtualWindow.paddingTop}px`, padding: 0 }}
                  />
                </tr>
              )}
              {visibleTableRows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-3 px-3.5">
                    <span className="font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {p.category}
                    </span>
                  </td>
                  <td className="py-3 px-3.5 font-mono text-slate-600 dark:text-slate-400 font-bold">
                    {p.code || '-'}
                  </td>
                  <td className="py-3 px-3.5 text-center font-bold text-indigo-700 dark:text-indigo-400">
                    {p.unitsPerCarton || 24}
                  </td>
                  <td className="py-3 px-3.5 font-black text-slate-900 dark:text-slate-100">
                    {p.name}
                  </td>
                  <td className="py-3 px-3.5 text-center font-bold text-slate-800 dark:text-slate-200">
                    {p.unitWeightKg} كغم ({p.unitWeightInput} {p.weightUnit === 'g' ? 'غم' : 'كغم'})
                  </td>
                  {currentUser.role === 'super_admin' && (
                    <td className="py-3 px-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => openEditModal(p)}
                          className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors cursor-pointer"
                        >
                          تعديل
                        </button>
                        <button
                          onClick={() => setConfirmDeleteProduct(p)}
                          className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                          title="حذف المنتج"
                          aria-label={`حذف المنتج ${p.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {shouldVirtualizeTable && virtualWindow.paddingBottom > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={currentUser.role === 'super_admin' ? 6 : 5}
                    style={{ height: `${virtualWindow.paddingBottom}px`, padding: 0 }}
                  />
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {paginated.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              الصفحة {formatNumber(paginated.currentPage, 0)} من {formatNumber(paginated.totalPages, 0)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!paginated.hasPrev}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={!paginated.hasNext}
                onClick={() => setCurrentPage((p) => Math.min(paginated.totalPages, p + 1))}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <span>التالي</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal (NO PRICE) */}
      {isAddProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-right space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                {editingProduct ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد للكتالوج'}
              </h3>
              <button
                onClick={() => setIsAddProductModalOpen(false)}
                aria-label="إغلاق النافذة"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المنتج</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: قشطة وردية 90 غم"
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm sm:text-xs font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">صنف المنتج</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-slate-100"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">كود المنتج</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="مثال: 30014880"
                    className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-mono text-sm sm:text-xs text-slate-900 dark:text-slate-100 text-left"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">عدد بالكرتون</label>
                  <input
                    type="number"
                    min="1"
                    value={unitsPerCarton}
                    onChange={(e) => setUnitsPerCarton(parseInt(e.target.value) || 24)}
                    className="w-full min-h-[44px] px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-sm sm:text-xs text-slate-900 dark:text-slate-100 text-center"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">وزن القطعة</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={unitWeightInput}
                    onChange={(e) => setUnitWeightInput(parseFloat(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-sm sm:text-xs text-slate-900 dark:text-slate-100 text-center"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الوحدة</label>
                  <select
                    value={weightUnit}
                    onChange={(e) => setWeightUnit(e.target.value as 'kg' | 'g')}
                    className="w-full min-h-[44px] px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="g">غرام (غم)</option>
                    <option value="kg">كيلوغرام (كغم)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddProductModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  حفظ المنتج
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {isAddCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-right space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">إضافة صنف جديد</h3>
              <button
                onClick={() => setIsAddCategoryModalOpen(false)}
                aria-label="إغلاق نافذة الصنف"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم الصنف الجديد</label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="مثال: مثلجات وأيس كريم"
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm sm:text-xs font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddCategoryModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  إضافة الصنف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Product Modal */}
      {confirmDeleteProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-right space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">تأكيد حذف المنتج</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من حذف المنتج <strong>{confirmDeleteProduct.name}</strong> من الكتالوج؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProduct(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await deleteProduct(confirmDeleteProduct.id);
                  if (!res.ok) {
                    setCatalogBanner(res.error || 'تعذر حذف المنتج');
                  }
                  setConfirmDeleteProduct(null);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                حذف المنتج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Modal matching user attachment image */}
      {isImportExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 text-right space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                  استيراد الأصناف من ملف Excel (.xlsx / .csv)
                </h3>
              </div>
              <button
                onClick={() => setIsImportExcelModalOpen(false)}
                aria-label="إغلاق نافذة الاستيراد"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>
                ارفع ملف إكسل مطابق تماماً للهيكلية المعتمدة:
                <strong className="text-slate-900 dark:text-slate-100 block mt-1">
                  (صنف المنتج · كود المنتج · عدد بالكرتون · اسم المنتج · وزن القطعة الواحدة)
                </strong>
              </p>

              <div className="grid grid-cols-1 sm:flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Upload className="w-4 h-4" />
                  <span>{isProcessingFile ? 'جاري القراءة...' : 'اختر ملف Excel من جهازك'}</span>
                </button>

                <button
                  type="button"
                  onClick={downloadExcelTemplate}
                  className="min-h-[44px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>تحميل نموذج إكسل معتمد</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>

              {importStatusMessage && (
                <div className="p-3 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800 rounded-xl text-indigo-900 dark:text-indigo-200 font-bold">
                  {importStatusMessage}
                </div>
              )}
            </div>

            {/* Preview Table */}
            {parsedItems.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  معاينة الأصناف المستخرجة ({parsedItems.length} صنف):
                </div>
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto max-h-48 overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-1.5 px-2.5">الصنف</th>
                        <th className="py-1.5 px-2.5">الكود</th>
                        <th className="py-1.5 px-2.5 text-center">عدد بالكرتون</th>
                        <th className="py-1.5 px-2.5">اسم المنتج</th>
                        <th className="py-1.5 px-2.5 text-center">وزن القطعة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parsedItems.slice(0, 8).map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-1 px-2.5 font-bold text-slate-700 dark:text-slate-300">{item.category}</td>
                          <td className="py-1 px-2.5 font-mono text-slate-600 dark:text-slate-400">{item.code}</td>
                          <td className="py-1 px-2.5 text-center text-slate-800 dark:text-slate-200">{item.unitsPerCarton}</td>
                          <td className="py-1 px-2.5 font-black text-slate-900 dark:text-slate-100">{item.name}</td>
                          <td className="py-1 px-2.5 text-center font-mono text-slate-700 dark:text-slate-300">{item.unitWeightKg} كغم</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                سيتم دمج الأصناف وتحديث الكتالوج فوراً
              </span>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportExcelModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={parsedItems.length === 0}
                  onClick={handleConfirmImport}
                  className="min-h-[44px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-xs cursor-pointer"
                >
                  اعتماد واستيراد ({parsedItems.length}) صنف
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
