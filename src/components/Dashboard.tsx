import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  Edit,
  FileSpreadsheet,
  FileText,
  Filter,
  Package,
  PlusCircle,
  RotateCcw,
  Search,
  Store,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Province, StoreType, VisitRecord } from '../types';
import { exportSingleVisitToExcel, exportVisitsToExcel } from '../utils/exportHelpers';
import { formatNumber, formatWeight } from '../utils/formatters';
import { canDeleteVisit, canEditVisit } from '../utils/visitLogic';
import { VisitLogger } from './VisitLogger';

interface Props {
  onOpenNewVisit: () => void;
  onOpenReports: (customerName?: string) => void;
}

export const Dashboard: React.FC<Props> = ({ onOpenNewVisit, onOpenReports }) => {
  const {
    currentUser,
    scopedVisits,
    scopedUsers,
    filters,
    setFilters,
    resetFilters,
    deleteVisit,
  } = useApp();

  const [confirmDeleteVisit, setConfirmDeleteVisit] = useState<VisitRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const canViewAllProvinces =
    currentUser?.role === 'super_admin' || currentUser?.role === 'sda_manager';

  // Filtered visits for dashboard view
  const filteredVisits = useMemo(() => {
    return scopedVisits.filter((v) => {
      if (filters.province !== 'all' && v.province !== filters.province) {
        return false;
      }
      if (filters.managerId && v.managerId !== filters.managerId) {
        return false;
      }
      if (filters.storeType && filters.storeType !== 'all' && v.storeType !== filters.storeType) {
        return false;
      }
      if (filters.category) {
        const hasCategory = v.items.some((i) => i.category === filters.category);
        if (!hasCategory) return false;
      }
      if (filters.dateFilter !== 'all') {
        const today = new Date().toISOString().split('T')[0];
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
        if (filters.dateFilter === 'today' && v.date !== today) return false;
        if (filters.dateFilter === 'yesterday' && v.date !== yesterday) return false;
        if (filters.dateFilter === 'this_week') {
          const now = new Date();
          const visitDate = new Date(v.date);
          const diffDays = (now.getTime() - visitDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 7) return false;
        }
        if (filters.dateFilter === 'this_month') {
          const currentMonth = new Date().toISOString().slice(0, 7);
          if (!v.date.startsWith(currentMonth)) return false;
        }
      }
      if (filters.searchQuery) {
        const query = filters.searchQuery.toLowerCase();
        const matchesCustomer = v.customerName.toLowerCase().includes(query);
        const matchesManager = v.managerName.toLowerCase().includes(query);
        const matchesOwner = (v.ownerName || '').toLowerCase().includes(query);
        if (!matchesCustomer && !matchesManager && !matchesOwner) {
          return false;
        }
      }
      return true;
    });
  }, [scopedVisits, filters]);

  // Aggregate KPI Calculations (English digits)
  const totalWeightKg = useMemo(
    () => filteredVisits.reduce((acc, v) => acc + v.totalWeightKg, 0),
    [filteredVisits]
  );
  const totalVisitsCount = filteredVisits.length;
  const totalItemsCount = useMemo(
    () => filteredVisits.reduce((acc, v) => acc + v.totalItemsCount, 0),
    [filteredVisits]
  );

  const uniqueShopsCount = useMemo(() => {
    return new Set(filteredVisits.map((v) => v.customerName)).size;
  }, [filteredVisits]);

  const avgWeightPerVisit = totalVisitsCount > 0 ? totalWeightKg / totalVisitsCount : 0;

  // Category breakdown sorted by total weight
  const categoryStats = useMemo(() => {
    const map: Record<string, { weight: number; qty: number }> = {};
    filteredVisits.forEach((v) => {
      v.items.forEach((item) => {
        if (!map[item.category]) {
          map[item.category] = { weight: 0, qty: 0 };
        }
        map[item.category].weight += item.totalWeightKg;
        map[item.category].qty += item.qty;
      });
    });

    return Object.entries(map)
      .map(([category, stats]) => ({
        category,
        weightKg: stats.weight,
        qty: stats.qty,
        share: totalWeightKg > 0 ? (stats.weight / totalWeightKg) * 100 : 0,
      }))
      .sort((a, b) => b.weightKg - a.weightKg);
  }, [filteredVisits, totalWeightKg]);

  // Sales Manager activity ranking (Within scoped users/visits)
  const managerRankings = useMemo(() => {
    const map: Record<
      string,
      { name: string; province: string; visits: number; weightKg: number; items: number; unavailable: number }
    > = {};

    scopedUsers
      .filter((u) => u.role === 'sales_manager')
      .forEach((mgr) => {
        map[mgr.id] = {
          name: mgr.name,
          province: mgr.province,
          visits: 0,
          weightKg: 0,
          items: 0,
          unavailable: 0,
        };
      });

    filteredVisits.forEach((v) => {
      if (!map[v.managerId]) {
        map[v.managerId] = {
          name: v.managerName,
          province: v.province,
          visits: 0,
          weightKg: 0,
          items: 0,
          unavailable: 0,
        };
      }
      map[v.managerId].visits += 1;
      map[v.managerId].weightKg += v.totalWeightKg;
      map[v.managerId].items += v.totalItemsCount;
      map[v.managerId].unavailable += v.unavailableItems?.length || 0;
    });

    return Object.values(map).sort((a, b) => b.weightKg - a.weightKg);
  }, [scopedUsers, filteredVisits]);

  // Cross-province comparison for Super Admin & SDA Manager
  const provinceComparison = useMemo(() => {
    if (!canViewAllProvinces) return [];

    const provinces: Province[] = ['تكريت', 'الأنبار', 'ديالى'];
    const allWeight = scopedVisits.reduce((acc, v) => acc + v.totalWeightKg, 0);

    return provinces.map((prov) => {
      const pVisits = scopedVisits.filter((v) => v.province === prov);
      const pWeight = pVisits.reduce((acc, v) => acc + v.totalWeightKg, 0);
      const pShops = new Set(pVisits.map((v) => v.customerName)).size;

      return {
        province: prov,
        visitsCount: pVisits.length,
        weightKg: pWeight,
        shopsCount: pShops,
        share: allWeight > 0 ? (pWeight / allWeight) * 100 : 0,
      };
    });
  }, [scopedVisits, canViewAllProvinces]);

  // Province statistics for interactive charts
  const provinceStatistics = useMemo(() => {
    const provinces: Province[] = ['تكريت', 'الأنبار', 'ديالى'];
    const totalVisits = scopedVisits.length;

    return provinces.map((prov) => {
      const pVisits = scopedVisits.filter((v) => v.province === prov);
      const visitsCount = pVisits.length;
      const visitShare = totalVisits > 0 ? (visitsCount / totalVisits) * 100 : 0;
      
      const totalWeightKg = pVisits.reduce((sum, v) => sum + v.totalWeightKg, 0);
      const availableItemsCount = pVisits.reduce((sum, v) => sum + v.totalItemsCount, 0);
      const unavailableItemsCount = pVisits.reduce((sum, v) => sum + (v.unavailableItems?.length || 0), 0);
      const shopsCount = new Set(pVisits.map((v) => v.customerName)).size;

      const categoryMap: Record<string, number> = {};
      pVisits.forEach((v) => {
        v.items.forEach((item) => {
          categoryMap[item.category] = (categoryMap[item.category] || 0) + item.qty;
        });
      });

      const topCategories = Object.entries(categoryMap)
        .map(([cat, qty]) => ({ cat, qty }))
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3);

      return {
        province: prov,
        visitsCount,
        visitShare,
        totalWeightKg,
        availableItemsCount,
        unavailableItemsCount,
        shopsCount,
        topCategories,
      };
    });
  }, [scopedVisits]);

  if (!currentUser) return null;

  const handleConfirmDelete = async () => {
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
    <div className="space-y-4 sm:space-y-6">
      {/* Dashboard Header */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 mb-1">
            <BarChart2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {currentUser.role === 'sales_manager'
                ? `متابعة قطاع محافظة ${currentUser.province}`
                : 'لوحة المتابعة اللحظية الموحدة (منطقة SDA)'}
            </span>
          </div>
          <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
            متابعة زيارات الزبائن وجرد الأصناف والأوزان
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">
            {currentUser.role === 'sales_manager'
              ? `متابعة زيارات مدير المبيعات وجرد الأصناف المتوفرة وغير المتوفرة في محافظة ${currentUser.province} فقط`
              : 'متابعة لحظية شاملة لزيارات مدراء المبيعات وجرد المحلات عبر تكريت، الأنبار، وديالى'}
          </p>
        </div>
      </div>

      {/* Quick Filters Bar (Collapsible on Mobile) */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowMobileFilters((prev) => !prev)}
            className="sm:hidden flex items-center gap-1.5 min-h-[40px] px-2 font-bold text-slate-800 cursor-pointer"
          >
            <Filter className="w-4 h-4 text-indigo-600" />
            <span>تصفية الزيارات المعروضة</span>
            <span className="text-[11px] text-indigo-600 font-black">
              ({showMobileFilters ? 'إخفاء' : 'عرض'})
            </span>
          </button>

          <span className="hidden sm:flex font-bold text-slate-700 items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-indigo-600" />
            <span>تصفية الزيارات المعروضة</span>
          </span>

          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] px-2.5 text-[11px] text-slate-600 hover:text-indigo-600 font-bold flex items-center gap-1 cursor-pointer rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط</span>
          </button>
        </div>

        <div
          className={`${
            showMobileFilters ? 'grid' : 'hidden sm:grid'
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs`}
        >
          {/* Province Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">المحافظة</label>
            {canViewAllProvinces ? (
              <select
                value={filters.province}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, province: e.target.value as Province | 'all' }))
                }
                className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-800"
              >
                <option value="all">كافة المحافظات (3)</option>
                <option value="تكريت">محافظة تكريت</option>
                <option value="الأنبار">محافظة الأنبار</option>
                <option value="ديالى">محافظة ديالى</option>
              </select>
            ) : (
              <div className="min-h-[44px] sm:min-h-[36px] flex items-center px-2.5 py-2 sm:py-1.5 bg-slate-100 border border-slate-200 rounded-xl sm:rounded-lg font-bold text-slate-800">
                محافظة {currentUser.province} (مقفلة)
              </div>
            )}
          </div>

          {/* Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">الفترة الزمنية</label>
            <select
              value={filters.dateFilter}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  dateFilter: e.target.value as typeof filters.dateFilter,
                }))
              }
              className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-800"
            >
              <option value="all">كافة التواريخ</option>
              <option value="today">اليوم فقط</option>
              <option value="yesterday">أمس</option>
              <option value="this_week">آخر 7 أيام</option>
              <option value="this_month">هذا الشهر</option>
            </select>
          </div>

          {/* Sales Manager Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">مدير المبيعات</label>
            <select
              value={filters.managerId}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, managerId: e.target.value }))
              }
              className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-800"
            >
              <option value="">كافة مدراء المبيعات</option>
              {scopedUsers
                .filter((u) => u.role === 'sales_manager')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.province})
                  </option>
                ))}
            </select>
          </div>

          {/* Store Type Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع المحل</label>
            <select
              value={filters.storeType || 'all'}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, storeType: e.target.value as StoreType | 'all' }))
              }
              className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-800"
            >
              <option value="all">كافة الأنواع (الكل)</option>
              <option value="جملة">جملة</option>
              <option value="مفرد">مفرد</option>
              <option value="مول">مول</option>
            </select>
          </div>

          {/* Search query */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">بحث عام</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
                placeholder="اسم المحل، مدير المبيعات..."
                className="w-full min-h-[44px] sm:min-h-[36px] pr-8 pl-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-sm sm:text-xs outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 tabular-nums">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-indigo-700 truncate">إجمالي الوزن المجرد</div>
            <div className="text-lg sm:text-2xl font-black text-slate-900 mt-1 truncate">
              {formatWeight(totalWeightKg).text}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 hidden sm:block">
              مجموع أوزان الأصناف المتوفرة لدى الزبائن
            </div>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">زيارات الجرد</div>
            <div className="text-lg sm:text-2xl font-black text-slate-900 mt-1">
              {formatNumber(totalVisitsCount, 0)} زيارة
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 hidden sm:block">
              مسجلة في النظام وموثقة
            </div>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">المحلات المزارة</div>
            <div className="text-lg sm:text-2xl font-black text-slate-900 mt-1">
              {formatNumber(uniqueShopsCount, 0)} محل
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 hidden sm:block">
              جملة، مفرد، ومولات مزارة
            </div>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">إجمالي القطع</div>
            <div className="text-lg sm:text-2xl font-black text-slate-900 mt-1">
              {formatNumber(totalItemsCount, 0)} قطعة
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 hidden sm:block">
              متوسط {formatNumber(avgWeightPerVisit, 1)} كغم لكل زيارة
            </div>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>
      </div>

      {/* Interactive Province Analytics & Charts */}
      {canViewAllProvinces && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-600 shrink-0" />
                <span>الرسوم البيانية وتحليلات المحافظات (نسب الزيارات، المتوفر، وغير المتوفر)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                إحصائيات ورسوم بيانية تفاعلية مقارنة بين محافظات تكريت، الأنبار، وديالى
              </p>
            </div>
            <span className="hidden sm:inline-block text-xs px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 font-black border border-indigo-200 shrink-0">
              تحديث لحظي
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 tabular-nums">
            {provinceStatistics.map((stat) => {
              const totalItems = stat.availableItemsCount + stat.unavailableItemsCount;
              const availRatio = totalItems > 0 ? (stat.availableItemsCount / totalItems) * 100 : 100;
              const unavailRatio = totalItems > 0 ? (stat.unavailableItemsCount / totalItems) * 100 : 0;

              return (
                <div
                  key={stat.province}
                  className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs hover:border-indigo-300 transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shrink-0">
                        {stat.province[0]}
                      </div>
                      <div>
                        <h4 className="font-black text-sm sm:text-base text-slate-900">
                          محافظة {stat.province}
                        </h4>
                        <span className="text-[11px] text-slate-500">
                          {formatNumber(stat.shopsCount, 0)} محل مسجل
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-black">
                      {formatNumber(stat.visitShare, 1)}% من الزيارات
                    </span>
                  </div>

                  {/* Visit Share Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold text-slate-700">
                      <span>نسبة الزيارات الميدانية:</span>
                      <span className="text-indigo-700">{formatNumber(stat.visitsCount, 0)} زيارة</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="bg-indigo-600 h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, stat.visitShare)}%` }}
                      />
                    </div>
                  </div>

                  {/* Available vs Unavailable Items Comparison */}
                  <div className="space-y-2 pt-2 border-t border-slate-200/70">
                    <div className="text-xs font-black text-slate-900">
                      مقارنة الأصناف (متوفرة مقابل غير متوفرة):
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                          <span>الأصناف المتوفرة:</span>
                        </span>
                        <strong className="text-emerald-900">
                          {formatNumber(stat.availableItemsCount, 0)} قطعة
                        </strong>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-600 h-full rounded-full transition-all"
                          style={{ width: `${availRatio}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-rose-700 font-bold flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
                          <span>الأصناف غير المتوفرة:</span>
                        </span>
                        <strong className="text-rose-900">
                          {formatNumber(stat.unavailableItemsCount, 0)} صنف
                        </strong>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-rose-600 h-full rounded-full transition-all"
                          style={{ width: `${unavailRatio}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Weight & Top Categories */}
                  <div className="pt-2 border-t border-slate-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>إجمالي الوزن المجرد:</span>
                      <strong className="text-slate-900">{formatWeight(stat.totalWeightKg).text}</strong>
                    </div>
                    {stat.topCategories.length > 0 && (
                      <div className="text-[11px] text-slate-500 truncate">
                        أبرز الأصناف: {stat.topCategories.map((c) => `${c.cat} (${formatNumber(c.qty, 0)})`).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2 Columns: Category Inventory Weight Share + Sales Managers Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                توفر الأصناف حسب الوزن المجرد (كغم)
              </h3>
              <p className="text-[11px] text-slate-500">
                ترتيب الأصناف الأكثر تواجداً وجرداً في محلات الزبائن
              </p>
            </div>
            <span className="text-xs text-indigo-600 font-bold tabular-nums">
              {formatNumber(categoryStats.length, 0)} أصناف مسجلة
            </span>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto tabular-nums">
            {categoryStats.map((cat) => (
              <div
                key={cat.category}
                className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex-1">
                  <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                    <span>{cat.category}</span>
                    <span className="font-mono text-indigo-700">
                      {formatNumber(cat.weightKg, 1)} كغم ({formatNumber(cat.qty, 0)} قطعة)
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{ width: `${Math.min(100, cat.share)}%` }}
                    />
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 font-mono w-10 text-left">
                  {formatNumber(cat.share, 0)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Sales Managers Activity Ranking */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                {currentUser.role === 'sales_manager'
                  ? `نشاط مدير مبيعات قطاع ${currentUser.province}`
                  : 'نشاط مدراء المبيعات في المحافظات'}
              </h3>
              <p className="text-[11px] text-slate-500">
                ترتيب مدراء المبيعات حسب إجمالي الأوزان والزيارات الموثقة
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              {formatNumber(managerRankings.length, 0)} مدراء
            </span>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto tabular-nums">
            {managerRankings.map((mgr, idx) => (
              <div
                key={`${mgr.name}-${idx}`}
                className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                    {formatNumber(idx + 1, 0)}
                  </span>
                  <div>
                    <div className="font-bold text-slate-900">{mgr.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {mgr.province} · {formatNumber(mgr.visits, 0)} زيارات منفذة
                    </div>
                  </div>
                </div>

                <div className="text-left font-mono">
                  <div className="font-black text-indigo-700">
                    {formatWeight(mgr.weightKg).text}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {formatNumber(mgr.items, 0)} قطعة · غير متوفر: {formatNumber(mgr.unavailable, 0)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Visits Section (Mobile Cards + Desktop Table) */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-black text-sm sm:text-base text-slate-900 tabular-nums">
              سجل زيارات وجرد الزبائن الأحدث ({formatNumber(filteredVisits.length, 0)} زيارة)
            </h3>
            <p className="text-xs text-slate-500">
              استعراض فوري مع إمكانية تنزيل تقرير أي زيارة بصيغة Excel (A4) أو PDF
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportVisitsToExcel(filteredVisits)}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl sm:rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>تصدير القائمة كاملة إلى Excel (A4)</span>
            </button>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-3 tabular-nums">
          {filteredVisits.slice(0, 10).map((v) => (
            <div
              key={v.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-black text-sm text-slate-900 truncate">{v.customerName}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{v.date}</span>
                    <span>·</span>
                    <span>{v.province}</span>
                    <span>·</span>
                    <span className="font-semibold text-slate-700">{v.storeType}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    المسؤول: <strong className="text-slate-700">{v.managerName}</strong>
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <div className="font-black text-sm text-indigo-800">
                    {formatWeight(v.totalWeightKg).text}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatNumber(v.items.length, 0)} صنف
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/80">
                <span className="font-bold text-indigo-700">
                  المتوفر: {formatNumber(v.totalItemsCount, 0)} قطعة
                </span>
                <span className="font-bold text-rose-700">
                  غير متوفر: {formatNumber(v.unavailableItems?.length || 0, 0)} صنف
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => exportSingleVisitToExcel(v)}
                  className="min-h-[42px] px-3 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReports(v.customerName)}
                  className="min-h-[42px] px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>تقرير / PDF</span>
                </button>
                {canEditVisit(v, currentUser) && (
                  <button
                    type="button"
                    onClick={() => setEditingVisit(v)}
                    className="min-h-[42px] px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit className="w-4 h-4 shrink-0" />
                    <span>تعديل</span>
                  </button>
                )}
                {canDeleteVisit(v, currentUser) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteVisit(v);
                    }}
                    className="min-h-[42px] px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    aria-label={`حذف الزيارة ${v.customerName}`}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>حذف</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-bold">تاريخ الزيارة</th>
                <th className="py-2.5 px-3 font-bold">المحل / الزبون</th>
                <th className="py-2.5 px-3 font-bold">نوع المحل</th>
                <th className="py-2.5 px-3 font-bold">المحافظة</th>
                <th className="py-2.5 px-3 font-bold">مدير المبيعات</th>
                <th className="py-2.5 px-3 font-bold text-center">الأصناف المتوفرة</th>
                <th className="py-2.5 px-3 font-bold text-center">غير المتوفرة</th>
                <th className="py-2.5 px-3 font-bold text-center">إجمالي الوزن</th>
                <th className="py-2.5 px-3 font-bold text-center">تنزيل التقرير</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredVisits.slice(0, 10).map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-900">
                    {v.date}
                  </td>
                  <td className="py-2.5 px-3 font-black text-slate-900">
                    <div>{v.customerName}</div>
                    {v.ownerName && (
                      <div className="text-[10px] text-slate-400 font-normal">{v.ownerName}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                      {v.storeType}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{v.province}</td>
                  <td className="py-2.5 px-3 text-slate-600 font-medium">{v.managerName}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-indigo-700">
                    {formatNumber(v.items.length, 0)} صنف ({formatNumber(v.totalItemsCount, 0)} قطعة)
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      {formatNumber(v.unavailableItems?.length || 0, 0)} صنف
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center font-black text-slate-900">
                    {formatWeight(v.totalWeightKg).text}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => exportSingleVisitToExcel(v)}
                        className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="تنزيل تقرير الزيارة Excel (A4)"
                        aria-label={`تنزيل إكسل لزيارة ${v.customerName}`}
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenReports(v.customerName)}
                        className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        title="عرض تقرير المحل وطباعة PDF"
                        aria-label={`عرض تقرير المحل ${v.customerName}`}
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      {canEditVisit(v, currentUser) && (
                        <button
                          type="button"
                          onClick={() => setEditingVisit(v)}
                          className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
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
                          className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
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

      {/* Confirm Delete Visit Modal (Branch Sales Manager only) */}
      {confirmDeleteVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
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
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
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
    </div>
  );
};
