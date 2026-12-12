import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  Download,
  Edit,
  FileSpreadsheet,
  FileText,
  Filter,
  Printer,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Province, StoreType, VisitPhoto, VisitRecord } from '../types';
import {
  exportCustomerReportToExcel,
  exportSingleVisitToExcel,
  exportVisitsToExcel,
} from '../utils/exportHelpers';
import { formatDate, formatNumber, formatWeight } from '../utils/formatters';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import {
  aggregateCustomerSummaries,
  buildCustomerInventoryDigest,
  canDeleteVisit,
  canEditVisit,
  getVisitTotalPhotosCount,
} from '../utils/visitLogic';
import { PrintableCustomerSummaryReport } from './PrintableCustomerSummaryReport';
import { PrintableVisitReport } from './PrintableVisitReport';
import { VisitLogger } from './VisitLogger';

interface Props {
  initialCustomerName?: string;
}

export const ReportsCenter: React.FC<Props> = ({ initialCustomerName }) => {
  const { scopedVisits, scopedUsers, currentUser, deleteVisit } = useApp();
  const [printingVisit, setPrintingVisit] = useState<VisitRecord | null>(null);
  const [capturingVisit, setCapturingVisit] = useState<VisitRecord | null>(null);
  const [isExportingCustomerPdf, setIsExportingCustomerPdf] = useState(false);
  const [isExportingVisitPdfId, setIsExportingVisitPdfId] = useState<string | null>(null);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [confirmDeleteVisit, setConfirmDeleteVisit] = useState<VisitRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const customerPdfCaptureRef = useRef<HTMLDivElement | null>(null);
  const visitPdfCaptureRef = useRef<HTMLDivElement | null>(null);

  const canViewAllProvinces =
    currentUser?.role === 'super_admin' || currentUser?.role === 'sda_manager';

  // Active view: defaults to 'all_visits' (سجل كافة الزيارات); 'customer_report' opens when selecting a shop
  const [viewMode, setViewMode] = useState<'customer_report' | 'all_visits'>('all_visits');

  // Customer Report selection & search
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerName, setSelectedCustomerName] = useState<string>('');
  const [mobileShopPickerOpen, setMobileShopPickerOpen] = useState(false);

  // General filters for all visits view
  const [filterProvince, setFilterProvince] = useState<Province | 'all'>(
    currentUser && currentUser.province !== 'all' ? (currentUser.province as Province) : 'all'
  );
  const [filterManager, setFilterManager] = useState<string>('');
  const [filterStoreType, setFilterStoreType] = useState<StoreType | 'all'>('all');
  const [filterDate, setFilterDate] = useState<string>('');

  // Sync filters when active user changes
  useEffect(() => {
    setFilterProvince(
      currentUser && currentUser.province !== 'all' ? (currentUser.province as Province) : 'all'
    );
    setFilterManager('');
  }, [currentUser]);

  // Extract unique customer names from scoped visits
  const uniqueCustomers = useMemo(
    () => aggregateCustomerSummaries(scopedVisits),
    [scopedVisits]
  );

  // Sync selected customer when initialCustomerName or scoped uniqueCustomers changes
  useEffect(() => {
    if (
      initialCustomerName &&
      uniqueCustomers.some((c) => c.name === initialCustomerName)
    ) {
      setSelectedCustomerName(initialCustomerName);
      setViewMode('customer_report');
      return;
    }

    if (uniqueCustomers.length === 0) {
      setSelectedCustomerName('');
    } else if (
      !selectedCustomerName ||
      !uniqueCustomers.some((c) => c.name === selectedCustomerName)
    ) {
      setSelectedCustomerName(uniqueCustomers[0].name);
    }
  }, [uniqueCustomers, selectedCustomerName, initialCustomerName]);

  // Filtered unique customers for selection list
  const filteredCustomerList = useMemo(() => {
    return uniqueCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
        c.province.toLowerCase().includes(customerSearch.toLowerCase())
    );
  }, [uniqueCustomers, customerSearch]);

  // Visits for currently selected customer
  const currentCustomerVisits = useMemo(() => {
    if (!selectedCustomerName) return [];
    return scopedVisits
      .filter((v) => v.customerName === selectedCustomerName)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [scopedVisits, selectedCustomerName]);

  // Selected customer unified single-page digest
  const customerDigest = useMemo(
    () => buildCustomerInventoryDigest(selectedCustomerName, currentCustomerVisits),
    [selectedCustomerName, currentCustomerVisits]
  );

  // Selected customer aggregate stats
  const customerStats = useMemo(() => {
    const visitsCount = currentCustomerVisits.length;
    const totalWeightKg = currentCustomerVisits.reduce((sum, v) => sum + v.totalWeightKg, 0);
    const totalItems = currentCustomerVisits.reduce((sum, v) => sum + v.totalItemsCount, 0);
    const totalUnavailable = currentCustomerVisits.reduce(
      (sum, v) => sum + (v.unavailableItems?.length || 0),
      0
    );
    const latestVisit = currentCustomerVisits[0];

    const categoryTotals: Record<string, { qty: number; weight: number }> = {};
    currentCustomerVisits.forEach((v) => {
      v.items.forEach((item) => {
        if (!categoryTotals[item.category]) {
          categoryTotals[item.category] = { qty: 0, weight: 0 };
        }
        categoryTotals[item.category].qty += item.qty;
        categoryTotals[item.category].weight += item.totalWeightKg;
      });
    });

    return {
      visitsCount,
      totalWeightKg,
      totalItems,
      totalUnavailable,
      latestVisit,
      categoryTotals,
    };
  }, [currentCustomerVisits]);

  // Filtered visits for "All Visits" view
  const allFilteredVisits = useMemo(() => {
    return scopedVisits.filter((v) => {
      const matchProv = filterProvince === 'all' || v.province === filterProvince;
      const matchMgr = !filterManager || v.managerId === filterManager;
      const matchType = filterStoreType === 'all' || v.storeType === filterStoreType;
      const matchDate = !filterDate || v.date === filterDate;
      return matchProv && matchMgr && matchType && matchDate;
    });
  }, [scopedVisits, filterProvince, filterManager, filterStoreType, filterDate]);

  useEffect(() => {
    const onAfterPrint = () => setPrintingVisit(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const handleDownloadCustomerPdf = async () => {
    if (!selectedCustomerName || currentCustomerVisits.length === 0) return;
    if (!customerPdfCaptureRef.current) return;
    setIsExportingCustomerPdf(true);
    setPdfFeedback(null);
    try {
      const safeName = selectedCustomerName.replace(/[\\/:*?"<>|]/g, '_');
      await exportElementToA4Pdf(customerPdfCaptureRef.current, {
        filename: `تقرير_المحل_${safeName}_A4.pdf`,
        orientation: 'portrait',
        fitSinglePage: true,
      });
      setPdfFeedback(`تم تحميل تقرير PDF للمحل (${selectedCustomerName})`);
      window.setTimeout(() => setPdfFeedback(null), 4000);
    } catch {
      setPdfFeedback('تعذر إنشاء ملف PDF، جاري فتح نافذة الطباعة...');
      window.print();
    } finally {
      setIsExportingCustomerPdf(false);
    }
  };

  const handleDownloadSingleVisitPdf = async (visit: VisitRecord) => {
    setIsExportingVisitPdfId(visit.id);
    setCapturingVisit(visit);
    setPdfFeedback(null);
    // Wait two animation frames so offscreen capture node renders the selected visit
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    try {
      if (visitPdfCaptureRef.current) {
        const safeName = visit.customerName.replace(/[\\/:*?"<>|]/g, '_');
        await exportElementToA4Pdf(visitPdfCaptureRef.current, {
          filename: `تقرير_زيارة_${safeName}_${visit.date}.pdf`,
          orientation: 'portrait',
          fitSinglePage: true,
        });
        setPdfFeedback(`تم تحميل تقرير PDF للزيارة (${visit.customerName})`);
        window.setTimeout(() => setPdfFeedback(null), 4000);
      }
    } catch {
      setPrintingVisit(visit);
      window.setTimeout(() => window.print(), 60);
    } finally {
      setIsExportingVisitPdfId(null);
      setCapturingVisit(null);
    }
  };

  const handlePrintNative = () => {
    setPrintingVisit(null);
    window.print();
  };

  if (!currentUser) return null;

  const handleConfirmDeleteVisit = async () => {
    if (!confirmDeleteVisit) return;
    setIsDeleting(true);
    setDeleteError(null);
    const res = await deleteVisit(confirmDeleteVisit.id);
    setIsDeleting(false);
    if (!res.ok) {
      setDeleteError(res.error || 'تعذر حذف الزيارة');
      return;
    }
    setConfirmDeleteVisit(null);
  };

  return (
    <>
      <div className="no-print space-y-6">
        {/* Top Header */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>تقارير جرد الزبائن والمحلات الميدانية</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              ملخص موحد لكل محل في صفحة واحدة بقياس A4 (بيانات المحل، ملخص الفئات، الأصناف المتوفرة، وغير المتوفرة وأسبابها) بصيغتي Excel و PDF
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
            {viewMode === 'customer_report' &&
              selectedCustomerName &&
              currentCustomerVisits.length > 0 && (
                <div className="hidden lg:flex lg:flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportCustomerReportToExcel(selectedCustomerName, currentCustomerVisits)
                    }
                    className="min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>تصدير صفحة واحدة (Excel A4)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExportingCustomerPdf}
                    onClick={handleDownloadCustomerPdf}
                    className="min-h-[44px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-black shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>
                      {isExportingCustomerPdf
                        ? 'جاري تجهيز PDF...'
                        : 'حفظ PDF (صفحة واحدة A4)'}
                    </span>
                  </button>
                </div>
              )}

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('all_visits')}
                className={`min-h-[42px] py-2 px-4 rounded-lg transition-all cursor-pointer text-center ${
                  viewMode === 'all_visits'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-700 hover:bg-white/70'
                }`}
              >
                {viewMode === 'customer_report'
                  ? '← العودة إلى سجل كافة الزيارات'
                  : '📋 سجل كافة الزيارات'}
              </button>
            </div>
          </div>
        </div>

        {/* VIEW 1: Dedicated Customer Report */}
        {viewMode === 'customer_report' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Mobile Compact Customer Switcher Banner */}
            <div className="no-print lg:hidden bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-500">المحل المختار حالياً</div>
                  <div className="font-black text-sm text-slate-900 truncate">
                    {selectedCustomerName || 'اختر محلاً من القائمة'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileShopPickerOpen((prev) => !prev)}
                className="min-h-[44px] px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer tabular-nums"
              >
                <span>
                  {mobileShopPickerOpen
                    ? 'إخفاء القائمة'
                    : `تغيير المحل (${formatNumber(uniqueCustomers.length, 0)})`}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileShopPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {/* Customer Selection Sidebar - Hidden on Print, Collapsible on Mobile */}
            <div
              className={`no-print lg:col-span-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3 ${
                mobileShopPickerOpen || !selectedCustomerName ? 'block' : 'hidden lg:block'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-bold text-xs text-slate-900 tabular-nums">
                  قائمة المحلات والزبائن ({formatNumber(uniqueCustomers.length, 0)})
                </span>
                <span className="text-[10px] text-slate-400">اختر محلاً لعرض تقريره</span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="ابحث باسم المحل أو المحافظة..."
                  className="w-full min-h-[44px] pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-xs text-slate-800 outline-none focus:bg-white focus:border-indigo-600"
                />
              </div>

              <div className="space-y-1.5 max-h-[420px] lg:max-h-[600px] overflow-y-auto tabular-nums">
                {filteredCustomerList.map((customer) => (
                  <button
                    type="button"
                    key={customer.name}
                    onClick={() => {
                      setSelectedCustomerName(customer.name);
                      setMobileShopPickerOpen(false);
                    }}
                    className={`w-full min-h-[52px] text-right p-3 rounded-xl border transition-all cursor-pointer ${
                      selectedCustomerName === customer.name
                        ? 'bg-indigo-50/90 border-indigo-300 ring-2 ring-indigo-200/50'
                        : 'bg-white border-slate-100 hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 truncate">
                        {customer.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-slate-100 text-slate-700 shrink-0">
                        {customer.storeType}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                      <span>قطاع {customer.province}</span>
                      <span className="text-indigo-600 font-bold">
                        {formatNumber(customer.count, 0)} زيارات
                      </span>
                    </div>

                    <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-between">
                      <span>غير متوفر: {formatNumber(customer.unavailableCount, 0)}</span>
                      <span>آخر زيارة: {customer.latestDate}</span>
                    </div>
                  </button>
                ))}

                {filteredCustomerList.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400">
                    لا توجد محلات مطابقة للبحث
                  </div>
                )}
              </div>
            </div>

            {/* Customer Report Details (Main Printable Area) */}
            <div className="lg:col-span-8 print:col-span-12 space-y-5">
              {selectedCustomerName && customerStats.latestVisit ? (
                <div className="bg-white p-4 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-5 sm:space-y-6 print:border-none print:p-0 print:shadow-none">
                  {/* Official SDA Print Letterhead */}
                  <div className="hidden print-only pb-3 border-b border-slate-200">
                    <div className="h-1.5 w-full bg-indigo-700 rounded-full mb-3" />
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <div className="flex items-center gap-2.5">
                        <img
                          src="/assets/aistudio/SDA_d8507cf2.JPG"
                          alt="شعار SDA"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <div className="font-black text-slate-900">منطقة المتابعة والجرد الميداني SDA</div>
                          <div className="text-[11px] text-slate-500">تغطية المحافظات: تكريت · الأنبار · ديالى</div>
                        </div>
                      </div>
                      <div className="text-left text-[11px] text-slate-600">
                        <div>تاريخ الطباعة: {new Date().toISOString().split('T')[0]}</div>
                        <div>عدد الزيارات: {formatNumber(customerStats.visitsCount, 0)} زيارة</div>
                      </div>
                    </div>
                  </div>

                  {/* Header for Print / Display */}
                  <div className="print-avoid-break flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-900">
                    <div>
                      <div className="text-xs font-bold text-indigo-700">
                        تقرير الجرد والزيارات الميدانية للمحل
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
                        {selectedCustomerName}
                      </h2>
                      <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2 sm:gap-3">
                        <span>نوع المحل: <strong>{customerStats.latestVisit.storeType}</strong></span>
                        <span>·</span>
                        <span>المحافظة: <strong>محافظة {customerStats.latestVisit.province}</strong></span>
                        <span>·</span>
                        <span>مدير المبيعات: <strong>{customerStats.latestVisit.managerName}</strong></span>
                        {customerStats.latestVisit.ownerName && (
                          <>
                            <span>·</span>
                            <span>المسؤول: <strong>{customerStats.latestVisit.ownerName}</strong></span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Actions - Hidden on Print */}
                    <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                      {canEditVisit(customerStats.latestVisit, currentUser) && (
                        <button
                          type="button"
                          onClick={() => setEditingVisit(customerStats.latestVisit)}
                          className="min-h-[44px] px-3.5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          title="تعديل بيانات زيارة المحل"
                        >
                          <Edit className="w-4 h-4 shrink-0" />
                          <span>تعديل الزيارة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          exportCustomerReportToExcel(selectedCustomerName, currentCustomerVisits)
                        }
                        className="col-span-2 sm:col-span-1 min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4 shrink-0" />
                        <span>تنزيل تقرير المحل Excel (A4)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isExportingCustomerPdf}
                        onClick={handleDownloadCustomerPdf}
                        className="min-h-[44px] px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-black shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {isExportingCustomerPdf
                            ? 'جاري التحميل...'
                            : 'حفظ PDF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handlePrintNative}
                        title="فتح حوار الطباعة المباشر"
                        className="min-h-[44px] px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>طباعة</span>
                      </button>
                    </div>
                  </div>
                  {pdfFeedback && (
                    <div className="no-print px-3.5 py-2 bg-indigo-50 border border-indigo-200 rounded-xl text-xs font-bold text-indigo-800">
                      {pdfFeedback}
                    </div>
                  )}

                  {/* Overall Summary KPI Cards */}
                  <div className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-3 text-right tabular-nums">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="text-[11px] font-bold text-slate-500">عدد الزيارات المنفذة</div>
                      <div className="text-xl font-black text-slate-900 mt-0.5">
                        {formatNumber(customerStats.visitsCount, 0)}
                      </div>
                      <div className="text-[10px] text-slate-400">زيارة جرد موثقة</div>
                    </div>

                    <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl">
                      <div className="text-[11px] font-bold text-indigo-700">إجمالي الوزن المجرد</div>
                      <div className="text-xl font-black text-indigo-950 mt-0.5">
                        {formatWeight(customerStats.totalWeightKg).text}
                      </div>
                      <div className="text-[10px] text-indigo-600">مجموع الأوزان المتوفرة</div>
                    </div>

                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="text-[11px] font-bold text-slate-500">إجمالي القطع المتوفرة</div>
                      <div className="text-xl font-black text-slate-900 mt-0.5">
                        {formatNumber(customerStats.totalItems, 0)}
                      </div>
                      <div className="text-[10px] text-slate-400">قطعة وعبوة مجرودة</div>
                    </div>

                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl">
                      <div className="text-[11px] font-bold text-rose-700">الأصناف غير المتوفرة</div>
                      <div className="text-xl font-black text-rose-900 mt-0.5">
                        {formatNumber(customerStats.totalUnavailable, 0)}
                      </div>
                      <div className="text-[10px] text-rose-600">آخر زيارة: {customerStats.latestVisit.date}</div>
                    </div>
                  </div>

                  {/* Category Inventory Breakdown */}
                  <div className="print-avoid-break space-y-3">
                    <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
                      ملخص الأصناف والفئات المتوفرة لمحل ({selectedCustomerName})
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs tabular-nums">
                      {customerDigest.categoryRows.map((cat) => (
                        <div
                          key={cat.category}
                          className="p-2.5 bg-slate-50/80 border border-slate-100 rounded-lg flex items-center justify-between"
                        >
                          <span className="font-bold text-slate-800">{cat.category}</span>
                          <div className="text-left font-mono">
                            <span className="font-black text-indigo-700">
                              {formatNumber(cat.qty, 0)} قطعة
                            </span>
                            <span className="text-[10px] text-slate-400 mr-1.5">
                              ({formatNumber(cat.totalWeightKg, 1)} كغم)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Consolidated Unavailable Items Summary Across All Visits for this Customer */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-rose-100 pb-2">
                      <h3 className="font-bold text-sm text-rose-900 tabular-nums">
                        ملخص الأصناف غير المتوفرة وأسبابها لدى محل ({selectedCustomerName}) — ({formatNumber(customerDigest.unavailableRows.length, 0)} صنف)
                      </h3>
                      <span className="text-[11px] text-slate-400">مدرجة ضمن ملف Excel و PDF ذي الصفحة الواحدة</span>
                    </div>
                    {customerDigest.unavailableRows.length > 0 ? (
                      <>
                        {/* Mobile Unavailable Cards */}
                        <div className="md:hidden divide-y divide-rose-100 border border-rose-200 rounded-xl overflow-hidden bg-white tabular-nums">
                          {customerDigest.unavailableRows.map((u, uIdx) => (
                            <div key={`m-${u.visitDate}-${u.productName}-${uIdx}`} className="p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 font-bold">
                                  {u.category}
                                </span>
                                <span className="text-slate-500 font-mono">{u.visitDate}</span>
                              </div>
                              <div className="font-bold text-xs text-slate-900">
                                {u.productName || 'غير محدد (على مستوى الصنف)'}
                              </div>
                              <div className="text-xs font-semibold text-rose-800">{u.reason}</div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Unavailable Table */}
                        <div className="hidden md:block overflow-x-auto border border-rose-200 rounded-xl">
                          <table className="w-full text-right text-xs border-collapse">
                            <thead className="bg-rose-50 text-rose-900">
                              <tr>
                                <th className="py-2 px-2.5 font-bold w-10">ت</th>
                                <th className="py-2 px-2.5 font-bold">تاريخ الزيارة</th>
                                <th className="py-2 px-2.5 font-bold">صنف المنتج</th>
                                <th className="py-2 px-2.5 font-bold">اسم المنتج</th>
                                <th className="py-2 px-2.5 font-bold">السبب الذي جعل الصنف غير متوفر</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-rose-100 tabular-nums">
                              {customerDigest.unavailableRows.map((u, uIdx) => (
                                <tr key={`${u.visitDate}-${u.productName}-${uIdx}`} className="bg-white">
                                  <td className="py-1.5 px-2.5 text-slate-400 font-mono text-[11px]">
                                    {formatNumber(uIdx + 1, 0)}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-slate-600">{u.visitDate}</td>
                                  <td className="py-1.5 px-2.5 text-slate-700 font-semibold">{u.category}</td>
                                  <td className="py-1.5 px-2.5 font-bold text-slate-900">
                                    {u.productName || 'غير محدد (على مستوى الصنف)'}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-rose-800 font-semibold">{u.reason}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800">
                        كافة الأصناف متوفرة ولا توجد نواقص مسجلة لدى هذا المحل.
                      </div>
                    )}
                  </div>

                  {/* Visits History Timeline */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-sm text-slate-900 tabular-nums">
                        سجل زيارات الجرد المنفذة لهذا المحل ({formatNumber(currentCustomerVisits.length, 0)} زيارة)
                      </h3>
                      <span className="text-xs text-slate-500">مرتبة من الأحدث إلى الأقدم</span>
                    </div>

                    <div className="space-y-4">
                      {currentCustomerVisits.map((visit, vIdx) => {
                        const unavailable = visit.unavailableItems || [];
                        return (
                          <div
                            key={visit.id}
                            className="print-avoid-break p-4 rounded-xl border border-slate-200 bg-white space-y-3 print:border-slate-300"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs tabular-nums">
                                  {formatNumber(vIdx + 1, 0)}
                                </span>
                                <div>
                                  <span className="font-bold text-xs text-slate-900">
                                    زيارة يوم {formatDate(visit.date)}
                                  </span>
                                  <span className="text-[11px] text-slate-500 mr-2">
                                    مدير المبيعات المسؤول: <strong>{visit.managerName}</strong>
                                  </span>
                                </div>
                              </div>

                              {/* Per-visit Excel, Print & Branch-Manager-Only Delete buttons */}
                              <div className="no-print flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => exportSingleVisitToExcel(visit)}
                                  className="min-h-[38px] px-3 py-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                  title="تنزيل إكسل لهذه الزيارة المحددة (A4)"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  <span>إكسل الزيارة</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isExportingVisitPdfId === visit.id}
                                  onClick={() => handleDownloadSingleVisitPdf(visit)}
                                  className="min-h-[38px] px-3 py-1.5 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 border border-indigo-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                  title="تحميل ملف PDF لهذه الزيارة المحددة"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>
                                    {isExportingVisitPdfId === visit.id
                                      ? 'جاري التحميل...'
                                      : 'PDF الزيارة'}
                                  </span>
                                </button>

                                {canEditVisit(visit, currentUser) && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingVisit(visit)}
                                    className="min-h-[38px] px-3 py-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                    title="تعديل بيانات هذه الزيارة"
                                    aria-label={`تعديل الزيارة ${visit.customerName} ${visit.date}`}
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                    <span>تعديل الزيارة</span>
                                  </button>
                                )}

                                {canDeleteVisit(visit, currentUser) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteError(null);
                                      setConfirmDeleteVisit(visit);
                                    }}
                                    className="min-h-[38px] px-3 py-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                    title="حذف الزيارة"
                                    aria-label={`حذف الزيارة ${visit.customerName} ${visit.date}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>حذف الزيارة</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Available Items Table (Desktop) + Cards (Mobile) */}
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-black text-indigo-900">
                                الأصناف المتوفرة لدى المحل
                              </div>

                              {/* Mobile Available Cards */}
                              <div className="md:hidden divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden tabular-nums">
                                {visit.items.map((item) => (
                                  <div key={`m-${item.productId}`} className="p-2.5 bg-white flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 truncate">{item.productName}</div>
                                      <div className="text-[11px] text-slate-500">
                                        {item.category} · وزن القطعة {formatNumber(item.unitWeightKg, 3)} كغم
                                      </div>
                                    </div>
                                    <div className="text-left shrink-0">
                                      <div className="font-black text-indigo-700">
                                        {formatNumber(item.qty, 0)} قطعة
                                      </div>
                                      <div className="text-[11px] font-bold text-slate-700">
                                        {formatNumber(item.totalWeightKg, 2)} كغم
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                <div className="p-2.5 bg-indigo-50/70 flex items-center justify-between text-xs font-black text-indigo-950">
                                  <span>مجموع الزيارة ({formatNumber(visit.items.length, 0)} صنف)</span>
                                  <span>
                                    {formatNumber(visit.totalItemsCount, 0)} قطعة · {formatNumber(visit.totalWeightKg, 2)} كغم
                                  </span>
                                </div>
                              </div>

                              {/* Desktop Available Table */}
                              <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-right text-xs border-collapse">
                                  <thead className="bg-slate-50 print:bg-slate-800 print:text-white text-slate-600">
                                    <tr>
                                      <th className="py-1.5 px-2.5 font-bold">ت</th>
                                      <th className="py-1.5 px-2.5 font-bold">صنف المنتج</th>
                                      <th className="py-1.5 px-2.5 font-bold">اسم المنتج</th>
                                      <th className="py-1.5 px-2.5 font-bold text-center">القطع المتوفرة</th>
                                      <th className="py-1.5 px-2.5 font-bold text-center">وزن القطعة</th>
                                      <th className="py-1.5 px-2.5 font-bold text-center">إجمالي الوزن</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 tabular-nums">
                                    {visit.items.map((item, itemIdx) => (
                                      <tr key={item.productId} className="even:bg-slate-50/50">
                                        <td className="py-1.5 px-2.5 text-slate-400 font-mono text-[11px]">
                                          {formatNumber(itemIdx + 1, 0)}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-slate-600">{item.category}</td>
                                        <td className="py-1.5 px-2.5 font-bold text-slate-900">
                                          {item.productName}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-center font-bold text-indigo-700">
                                          {formatNumber(item.qty, 0)} قطعة
                                        </td>
                                        <td className="py-1.5 px-2.5 text-center text-slate-600">
                                          {formatNumber(item.unitWeightKg, 3)} كغم
                                        </td>
                                        <td className="py-1.5 px-2.5 text-center font-bold text-slate-900">
                                          {formatNumber(item.totalWeightKg, 2)} كغم
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot>
                                    <tr className="bg-indigo-50/70 font-black text-indigo-950 border-t border-indigo-200 tabular-nums">
                                      <td colSpan={3} className="py-1.5 px-2.5 text-right">
                                        مجموع الزيارة ({formatNumber(visit.items.length, 0)} صنف)
                                      </td>
                                      <td className="py-1.5 px-2.5 text-center">
                                        {formatNumber(visit.totalItemsCount, 0)} قطعة
                                      </td>
                                      <td className="py-1.5 px-2.5 text-center">-</td>
                                      <td className="py-1.5 px-2.5 text-center">
                                        {formatNumber(visit.totalWeightKg, 2)} كغم
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>

                            {/* Unavailable Items & Reasons (Mobile Cards + Desktop Table) */}
                            {unavailable.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <div className="text-[11px] font-black text-rose-800">
                                  الأصناف غير المتوفرة وأسباب عدم توفرها ({formatNumber(unavailable.length, 0)} صنف)
                                </div>

                                <div className="md:hidden divide-y divide-rose-100 border border-rose-200 rounded-xl overflow-hidden bg-white">
                                  {unavailable.map((u, uIdx) => (
                                    <div key={`mu-${u.productId}-${uIdx}`} className="p-2.5 space-y-0.5 text-xs">
                                      <div className="text-[11px] font-bold text-slate-600">{u.category}</div>
                                      <div className="font-bold text-slate-900">
                                        {u.productName || 'غير محدد (على مستوى الصنف)'}
                                      </div>
                                      <div className="text-rose-800 font-semibold">{u.reason}</div>
                                    </div>
                                  ))}
                                </div>

                                <div className="hidden md:block overflow-x-auto border border-rose-200 rounded-lg">
                                  <table className="w-full text-right text-xs border-collapse">
                                    <thead className="bg-rose-50 text-rose-900">
                                      <tr>
                                        <th className="py-1.5 px-2.5 font-bold w-10">ت</th>
                                        <th className="py-1.5 px-2.5 font-bold">صنف المنتج</th>
                                        <th className="py-1.5 px-2.5 font-bold">اسم المنتج</th>
                                        <th className="py-1.5 px-2.5 font-bold">السبب الذي جعل الصنف غير متوفر</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-rose-100 tabular-nums">
                                      {unavailable.map((u, uIdx) => (
                                        <tr key={`${u.productId}-${uIdx}`} className="bg-white">
                                          <td className="py-1.5 px-2.5 text-slate-400 font-mono text-[11px]">
                                            {formatNumber(uIdx + 1, 0)}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-slate-700 font-semibold">
                                            {u.category}
                                          </td>
                                          <td className="py-1.5 px-2.5 font-bold text-slate-900">
                                            {u.productName || 'غير محدد (على مستوى الصنف)'}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-rose-800 font-semibold">
                                            {u.reason}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Visit Photos Sections (Available, Unavailable/Competitors, General Visit) */}
                            {getVisitTotalPhotosCount(visit) > 0 && (
                              <div className="space-y-3 pt-1">
                                {(
                                  [
                                    {
                                      label: 'صور الأصناف المتوفرة لدى المحل',
                                      photos: visit.availablePhotos || [],
                                      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                                    },
                                    {
                                      label: 'صور الأصناف غير المتوفرة ومنتجات الشركات المنافسة',
                                      photos: visit.unavailablePhotos || [],
                                      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
                                    },
                                    {
                                      label: 'صور الزيارة الميدانية العامة',
                                      photos: visit.visitPhotos || [],
                                      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                                    },
                                  ] as Array<{
                                    label: string;
                                    photos: VisitPhoto[];
                                    badgeClass: string;
                                  }>
                                )
                                  .filter((group) => group.photos.length > 0)
                                  .map((group) => (
                                    <div key={group.label} className="space-y-2">
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-black ${group.badgeClass}`}
                                        >
                                          <Camera className="w-3 h-3" />
                                          <span>{group.label}</span>
                                          <span className="tabular-nums">
                                            ({formatNumber(group.photos.length, 0)})
                                          </span>
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                        {group.photos.map((photo, pIdx) => (
                                          <div
                                            key={photo.id}
                                            className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                                          >
                                            <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                                              <img
                                                src={photo.dataUrl}
                                                alt={photo.caption || `${group.label} ${pIdx + 1}`}
                                                className="w-full h-full object-cover"
                                              />
                                            </div>
                                            <div className="px-2 py-1.5 text-[11px] font-bold text-slate-800 bg-white border-t border-slate-200">
                                              {photo.caption || 'صورة موثقة'}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                              </div>
                            )}

                            {/* Visit Footer: totals & notes */}
                            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-50 p-2.5 rounded-lg">
                              <div className="text-slate-600">
                                <strong>ملاحظات مدير المبيعات: </strong>
                                {visit.notes || 'لا توجد ملاحظات إضافية.'}
                              </div>

                              <div className="font-bold text-indigo-950 tabular-nums">
                                إجمالي وزن الجرد:{' '}
                                <span className="text-indigo-700 font-black">
                                  {formatWeight(visit.totalWeightKg).text}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Footer note */}
                  <div className="hidden print-only mt-5 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                    <span>منطقة SDA للزيارات والجرد الميداني</span>
                    <span>تصميم وبرمجة ياسر عامر</span>
                  </div>
                </div>
              ) : (
                <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 text-xs">
                  اختر محلاً من القائمة الجانبية لعرض تقريره وتنزيله
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2: All Visits Table (Desktop) + Cards (Mobile) */}
        {viewMode === 'all_visits' && (
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
            {/* Filters Bar - Hidden on Print */}
            <div className="no-print p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-200">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Filter className="w-4 h-4 text-indigo-600" />
                  <span>تصفية سجل الزيارات الميدانية</span>
                </span>

                <button
                  type="button"
                  onClick={() => exportVisitsToExcel(allFilteredVisits)}
                  className="min-h-[42px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>تصدير الزيارات المصفاة إلى Excel (A4)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">المحافظة</label>
                  {canViewAllProvinces ? (
                    <select
                      value={filterProvince}
                      onChange={(e) => setFilterProvince(e.target.value as Province | 'all')}
                      className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm sm:text-xs"
                    >
                      <option value="all">كافة المحافظات (الكل)</option>
                      <option value="تكريت">محافظة تكريت</option>
                      <option value="الأنبار">محافظة الأنبار</option>
                      <option value="ديالى">محافظة ديالى</option>
                    </select>
                  ) : (
                    <div className="min-h-[44px] flex items-center px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                      محافظة {currentUser.province} فقط
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">مدير المبيعات</label>
                  <select
                    value={filterManager}
                    onChange={(e) => setFilterManager(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm sm:text-xs"
                  >
                    <option value="">كافة مدراء المبيعات</option>
                    {scopedUsers
                      .filter((u) => u.role === 'sales_manager')
                      .map((mgr) => (
                        <option key={mgr.id} value={mgr.id}>
                          {mgr.name} ({mgr.province})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع المحل</label>
                  <select
                    value={filterStoreType}
                    onChange={(e) => setFilterStoreType(e.target.value as StoreType | 'all')}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm sm:text-xs"
                  >
                    <option value="all">كافة الأنواع (الكل)</option>
                    <option value="جملة">جملة</option>
                    <option value="مفرد">مفرد</option>
                    <option value="مول">مول</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">تاريخ محدد</label>
                  <input
                    type="date"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm sm:text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Mobile All Visits Cards */}
            <div className="md:hidden space-y-3 tabular-nums">
              {allFilteredVisits.map((v) => (
                <div
                  key={`m-visit-${v.id}`}
                  className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerName(v.customerName);
                          setViewMode('customer_report');
                        }}
                        className="font-black text-sm text-indigo-700 hover:underline cursor-pointer text-right block truncate"
                      >
                        {v.customerName}
                      </button>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {v.date} · {v.province} · {v.managerName}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                      {v.storeType}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2 rounded-lg text-[11px]">
                    <div>
                      <div className="text-slate-500">المتوفر</div>
                      <div className="font-black text-slate-900">
                        {formatNumber(v.items.length, 0)} صنف
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">النواقص</div>
                      <div className="font-black text-rose-700">
                        {formatNumber(v.unavailableItems?.length || 0, 0)} صنف
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">الوزن</div>
                      <div className="font-black text-indigo-900">
                        {formatWeight(v.totalWeightKg).text}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => exportSingleVisitToExcel(v)}
                      className="flex-1 min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExportingVisitPdfId === v.id}
                      onClick={() => handleDownloadSingleVisitPdf(v)}
                      className="flex-1 min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 border border-indigo-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerName(v.customerName);
                        setViewMode('customer_report');
                      }}
                      className="flex-1 min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>التقرير</span>
                    </button>
                    {canEditVisit(v, currentUser) && (
                      <button
                        type="button"
                        onClick={() => setEditingVisit(v)}
                        className="min-w-[40px] min-h-[40px] p-2 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center justify-center cursor-pointer"
                        title="تعديل الزيارة"
                        aria-label={`تعديل الزيارة ${v.customerName}`}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                    {canDeleteVisit(v, currentUser) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setConfirmDeleteVisit(v);
                        }}
                        className="min-w-[40px] min-h-[40px] p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center justify-center cursor-pointer"
                        aria-label={`حذف الزيارة ${v.customerName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {allFilteredVisits.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-400">
                  لا توجد زيارات مطابقة للتصفية الحالية
                </div>
              )}
            </div>

            {/* Desktop Visits Table */}
            <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 font-bold">ت</th>
                    <th className="py-3 px-3 font-bold">تاريخ الزيارة</th>
                    <th className="py-3 px-3 font-bold">اسم المحل / الزبون</th>
                    <th className="py-3 px-3 font-bold">النوع</th>
                    <th className="py-3 px-3 font-bold">المحافظة</th>
                    <th className="py-3 px-3 font-bold">مدير المبيعات</th>
                    <th className="py-3 px-3 font-bold text-center">الأصناف المتوفرة</th>
                    <th className="py-3 px-3 font-bold text-center">غير المتوفرة</th>
                    <th className="py-3 px-3 font-bold text-center">إجمالي الوزن</th>
                    <th className="py-3 px-3 font-bold text-center no-print">تنزيل التقرير</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {allFilteredVisits.map((v, idx) => (
                    <tr key={v.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                        {formatNumber(idx + 1, 0)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{v.date}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomerName(v.customerName);
                            setViewMode('customer_report');
                          }}
                          className="font-black text-indigo-700 hover:underline cursor-pointer text-right"
                        >
                          {v.customerName}
                        </button>
                        {v.ownerName && (
                          <div className="text-[10px] text-slate-400">{v.ownerName}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {v.storeType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{v.province}</td>
                      <td className="py-2.5 px-3 text-slate-600 font-medium">{v.managerName}</td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-800">
                        {formatNumber(v.items.length, 0)} صنف ({formatNumber(v.totalItemsCount, 0)} قطعة)
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {formatNumber(v.unavailableItems?.length || 0, 0)} صنف
                          </span>
                          {getVisitTotalPhotosCount(v) > 0 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                              <Camera className="w-3 h-3" />
                              <span>{formatNumber(getVisitTotalPhotosCount(v), 0)}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-indigo-900">
                        {formatWeight(v.totalWeightKg).text}
                      </td>
                      <td className="py-2.5 px-3 text-center no-print">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => exportSingleVisitToExcel(v)}
                            className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                            title="تنزيل ملف Excel لهذه الزيارة (A4)"
                            aria-label={`تنزيل ملف Excel لزيارة ${v.customerName}`}
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isExportingVisitPdfId === v.id}
                            onClick={() => handleDownloadSingleVisitPdf(v)}
                            className="p-1.5 text-slate-600 hover:text-indigo-800 hover:bg-indigo-50 disabled:opacity-50 rounded transition-colors cursor-pointer"
                            title="تحميل ملف PDF لهذه الزيارة"
                            aria-label={`تحميل تقرير PDF لزيارة ${v.customerName}`}
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomerName(v.customerName);
                              setViewMode('customer_report');
                            }}
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                            title="فتح تقرير الزبون الكامل"
                            aria-label={`فتح تقرير المحل ${v.customerName}`}
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEditVisit(v, currentUser) && (
                            <button
                              type="button"
                              onClick={() => setEditingVisit(v)}
                              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded transition-colors cursor-pointer"
                              title="تعديل بيانات الزيارة"
                              aria-label={`تعديل الزيارة ${v.customerName}`}
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          {canDeleteVisit(v, currentUser) && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setConfirmDeleteVisit(v);
                              }}
                              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                              title="حذف الزيارة"
                              aria-label={`حذف الزيارة ${v.customerName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Confirm Delete Visit Modal (Branch Sales Manager only) */}
      {confirmDeleteVisit && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-right space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-black text-sm text-slate-900">تأكيد حذف زيارة الزبون</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              هل أنت متأكد من حذف زيارة الزبون{' '}
              <strong className="text-slate-900">{confirmDeleteVisit.customerName}</strong> بتاريخ{' '}
              <strong className="font-mono">{confirmDeleteVisit.date}</strong>؟ لا يمكن التراجع عن
              هذا الإجراء.
            </p>
            {deleteError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs font-bold text-rose-700">
                {deleteError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setConfirmDeleteVisit(null);
                  setDeleteError(null);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteVisit}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {isDeleting ? 'جاري الحذف...' : 'تأكيد حذف الزيارة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Visit Modal */}
      {editingVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full my-6 max-h-[92dvh] flex flex-col text-right overflow-hidden min-w-0">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/80">
              <div className="min-w-0">
                <h3 className="font-black text-base text-slate-900 truncate">
                  تعديل زيارة ({editingVisit.customerName})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تاريخ الزيارة: {editingVisit.date} · مدير المبيعات: {editingVisit.managerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingVisit(null)}
                aria-label="إغلاق نافذة التعديل"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto">
              <VisitLogger
                initialVisit={editingVisit}
                onVisitSaved={() => setEditingVisit(null)}
                onCancelEdit={() => setEditingVisit(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Offscreen Capture Nodes for reliable direct PDF downloads */}
      <div
        aria-hidden="true"
        className="no-print fixed -left-[10000px] top-0 pointer-events-none"
      >
        {viewMode === 'customer_report' &&
          selectedCustomerName &&
          currentCustomerVisits.length > 0 && (
            <PrintableCustomerSummaryReport
              ref={customerPdfCaptureRef}
              customerName={selectedCustomerName}
              visits={currentCustomerVisits}
              mode="capture"
            />
          )}
        {capturingVisit && (
          <PrintableVisitReport
            ref={visitPdfCaptureRef}
            visit={capturingVisit}
            mode="capture"
          />
        )}
      </div>

      {/* Printable A4 Sheet: either selected single visit OR unified 1-page A4 Customer Summary */}
      {printingVisit ? (
        <PrintableVisitReport visit={printingVisit} mode="print" />
      ) : (
        viewMode === 'customer_report' &&
        selectedCustomerName &&
        currentCustomerVisits.length > 0 && (
          <PrintableCustomerSummaryReport
            customerName={selectedCustomerName}
            visits={currentCustomerVisits}
            mode="print"
          />
        )
      )}
    </>
  );
};
