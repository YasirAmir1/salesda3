import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Layers,
  MapPin,
  Package,
  RotateCcw,
  Search,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CustomerGrade, Province, StoreType } from '../types';
import { formatNumber, formatWeight } from '../utils/formatters';
import { useDebounce } from '../hooks/useDebounce';
import { DashboardSkeleton } from './SkeletonLoaders';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  onOpenNewVisit?: () => void;
}

export const Dashboard: React.FC<Props> = () => {
  const {
    currentUser,
    scopedVisits,
    scopedUsers,
    filters,
    setFilters,
    resetFilters,
    isInitialDataLoaded,
    hasMoreVisits,
    loadMoreVisits,
  } = useApp();

  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [searchInput, setSearchInput] = useState(filters.searchQuery);
  const debouncedSearchInput = useDebounce(searchInput, 220);

  useEffect(() => {
    setFilters((prev) =>
      prev.searchQuery === debouncedSearchInput
        ? prev
        : { ...prev, searchQuery: debouncedSearchInput }
    );
  }, [debouncedSearchInput, setFilters]);

  useEffect(() => {
    if (filters.searchQuery === '' && searchInput !== '') {
      setSearchInput('');
    }
  }, [filters.searchQuery]);

  const canViewAllProvinces =
    currentUser?.role === 'super_admin' || currentUser?.role === 'sda_manager';

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.province !== 'all') count += 1;
    if (filters.dateFilter !== 'all') count += 1;
    if (filters.managerId) count += 1;
    if (filters.storeType && filters.storeType !== 'all') count += 1;
    if (filters.category) count += 1;
    if (filters.searchQuery.trim()) count += 1;
    return count;
  }, [filters]);

  // Visits filtered without province filter (used for cross-province comparison when all provinces are visible)
  const visitsMatchingNonProvinceFilters = useMemo(() => {
    return scopedVisits.filter((v) => {
      if (filters.managerId && v.managerId !== filters.managerId) return false;
      if (filters.storeType && filters.storeType !== 'all' && v.storeType !== filters.storeType) {
        return false;
      }
      if (filters.category && !v.items.some((i) => i.category === filters.category)) {
        return false;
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
      if (filters.searchQuery.trim()) {
        const query = filters.searchQuery.trim().toLowerCase();
        const matchesCustomer = v.customerName.toLowerCase().includes(query);
        const matchesManager = v.managerName.toLowerCase().includes(query);
        const matchesOwner = (v.ownerName || '').toLowerCase().includes(query);
        if (!matchesCustomer && !matchesManager && !matchesOwner) return false;
      }
      return true;
    });
  }, [scopedVisits, filters]);

  // Final filtered visits for dashboard KPIs and breakdowns
  const filteredVisits = useMemo(() => {
    if (filters.province === 'all') return visitsMatchingNonProvinceFilters;
    return visitsMatchingNonProvinceFilters.filter((v) => v.province === filters.province);
  }, [visitsMatchingNonProvinceFilters, filters.province]);

  // Aggregate KPI calculations
  const totalWeightKg = useMemo(
    () => filteredVisits.reduce((acc, v) => acc + v.totalWeightKg, 0),
    [filteredVisits]
  );
  const totalVisitsCount = filteredVisits.length;
  const totalItemsCount = useMemo(
    () => filteredVisits.reduce((acc, v) => acc + v.totalItemsCount, 0),
    [filteredVisits]
  );
  const totalUnavailableCount = useMemo(
    () => filteredVisits.reduce((acc, v) => acc + (v.unavailableItems?.length || 0), 0),
    [filteredVisits]
  );
  const uniqueShopsCount = useMemo(
    () => new Set(filteredVisits.map((v) => v.customerName)).size,
    [filteredVisits]
  );

  const avgWeightPerVisit = totalVisitsCount > 0 ? totalWeightKg / totalVisitsCount : 0;
  const avgItemsPerVisit = totalVisitsCount > 0 ? totalItemsCount / totalVisitsCount : 0;

  const weightMetrics = useMemo(() => {
    const formatted = formatWeight(totalWeightKg);
    const isTons = totalWeightKg >= 1000;
    return {
      primaryValue: isTons ? formatNumber(formatted.tons, 2) : formatNumber(totalWeightKg, 1),
      primaryUnit: isTons ? 'طن' : 'كغم',
      secondaryExact: isTons
        ? `${formatNumber(totalWeightKg, 0)} كغم صافي`
        : `${formatNumber(avgWeightPerVisit, 1)} كغم/زيارة`,
    };
  }, [totalWeightKg, avgWeightPerVisit]);

  const totalInventoryChecks = totalItemsCount + totalUnavailableCount;
  const availabilityRate =
    totalInventoryChecks > 0 ? (totalItemsCount / totalInventoryChecks) * 100 : 100;

  // Store type & customer grade mix
  const storeMix = useMemo(() => {
    const counts: Record<StoreType, number> = { جملة: 0, مفرد: 0, مول: 0 };
    const grades: Record<CustomerGrade, number> = { ممتاز: 0, جيد: 0, جديد: 0 };
    let gradedCount = 0;

    filteredVisits.forEach((v) => {
      if (v.storeType in counts) {
        counts[v.storeType] += 1;
      }
      if (v.customerGrade && v.customerGrade in grades) {
        grades[v.customerGrade] += 1;
        gradedCount += 1;
      }
    });

    return { counts, grades, gradedCount };
  }, [filteredVisits]);

  // Category breakdown sorted by total weight
  const categoryStats = useMemo(() => {
    const map: Record<string, { weight: number; qty: number; visits: number }> = {};
    filteredVisits.forEach((v) => {
      const seenCats = new Set<string>();
      v.items.forEach((item) => {
        if (!map[item.category]) {
          map[item.category] = { weight: 0, qty: 0, visits: 0 };
        }
        map[item.category].weight += item.totalWeightKg;
        map[item.category].qty += item.qty;
        if (!seenCats.has(item.category)) {
          map[item.category].visits += 1;
          seenCats.add(item.category);
        }
      });
    });

    return Object.entries(map)
      .map(([category, stats]) => ({
        category,
        weightKg: stats.weight,
        qty: stats.qty,
        visits: stats.visits,
        share: totalWeightKg > 0 ? (stats.weight / totalWeightKg) * 100 : 0,
      }))
      .sort((a, b) => b.weightKg - a.weightKg);
  }, [filteredVisits, totalWeightKg]);

  // Sales Manager activity ranking
  const managerRankings = useMemo(() => {
    const map: Record<
      string,
      {
        id: string;
        name: string;
        province: string;
        visits: number;
        shops: Set<string>;
        weightKg: number;
        items: number;
        unavailable: number;
      }
    > = {};

    scopedUsers
      .filter((u) => u.role === 'sales_manager')
      .filter((u) => filters.province === 'all' || u.province === filters.province)
      .forEach((mgr) => {
        map[mgr.id] = {
          id: mgr.id,
          name: mgr.name,
          province: mgr.province,
          visits: 0,
          shops: new Set(),
          weightKg: 0,
          items: 0,
          unavailable: 0,
        };
      });

    filteredVisits.forEach((v) => {
      if (!map[v.managerId]) {
        map[v.managerId] = {
          id: v.managerId,
          name: v.managerName,
          province: v.province,
          visits: 0,
          shops: new Set(),
          weightKg: 0,
          items: 0,
          unavailable: 0,
        };
      }
      map[v.managerId].visits += 1;
      map[v.managerId].shops.add(v.customerName);
      map[v.managerId].weightKg += v.totalWeightKg;
      map[v.managerId].items += v.totalItemsCount;
      map[v.managerId].unavailable += v.unavailableItems?.length || 0;
    });

    const list = Object.values(map)
      .map((entry) => ({
        id: entry.id,
        name: entry.name,
        province: entry.province,
        visits: entry.visits,
        shopsCount: entry.shops.size,
        weightKg: entry.weightKg,
        items: entry.items,
        unavailable: entry.unavailable,
      }))
      .sort((a, b) => b.weightKg - a.weightKg || b.visits - a.visits);

    const maxWeight = list.reduce((max, m) => Math.max(max, m.weightKg), 0);
    return list.map((m) => ({
      ...m,
      relativeShare: maxWeight > 0 ? (m.weightKg / maxWeight) * 100 : 0,
    }));
  }, [scopedUsers, filteredVisits, filters.province]);

  // Province comparison cards (coherent with non-province filters)
  const provinceStatistics = useMemo(() => {
    const provinces: Province[] = ['تكريت', 'الأنبار', 'ديالى'];
    const totalVisits = visitsMatchingNonProvinceFilters.length;
    const totalAllWeight = visitsMatchingNonProvinceFilters.reduce(
      (sum, v) => sum + v.totalWeightKg,
      0
    );

    return provinces.map((prov) => {
      const pVisits = visitsMatchingNonProvinceFilters.filter((v) => v.province === prov);
      const visitsCount = pVisits.length;
      const visitShare = totalVisits > 0 ? (visitsCount / totalVisits) * 100 : 0;

      const weightKg = pVisits.reduce((sum, v) => sum + v.totalWeightKg, 0);
      const weightShare = totalAllWeight > 0 ? (weightKg / totalAllWeight) * 100 : 0;
      const availableItemsCount = pVisits.reduce((sum, v) => sum + v.totalItemsCount, 0);
      const unavailableItemsCount = pVisits.reduce(
        (sum, v) => sum + (v.unavailableItems?.length || 0),
        0
      );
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
        weightKg,
        weightShare,
        availableItemsCount,
        unavailableItemsCount,
        shopsCount,
        topCategories,
      };
    });
  }, [visitsMatchingNonProvinceFilters]);

  if (!currentUser) return null;

  if (!isInitialDataLoaded && scopedVisits.length === 0) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Executive Header + Integrated Filter Bar */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-400">
              <BarChart2 className="w-4 h-4 shrink-0" />
              <span>
                {currentUser.role === 'sales_manager'
                  ? `قطاع محافظة ${currentUser.province}`
                  : 'لوحة المتابعة الموحدة · منطقة SDA'}
              </span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-600 dark:text-slate-300 font-bold tabular-nums">
                {formatNumber(totalVisitsCount, 0)} زيارة معروضة
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-950 dark:text-slate-100 tracking-tight">
              متابعة زيارات الزبائن وجرد الأصناف والأوزان
            </h1>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMobileFilters((prev) => !prev)}
              className="sm:hidden min-h-[44px] flex-1 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-black flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>تصفية البيانات</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-700 text-white text-[10px] tabular-nums">
                    {formatNumber(activeFilterCount, 0)}
                  </span>
                )}
              </span>
              {showMobileFilters ? (
                <ChevronUp className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-black text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>مسح الفلاتر ({formatNumber(activeFilterCount, 0)})</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls */}
        <div
          className={`${
            showMobileFilters ? 'grid' : 'hidden sm:grid'
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs`}
        >
          {/* Province Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">المحافظة</label>
            {canViewAllProvinces ? (
              <select
                value={filters.province}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    province: e.target.value as Province | 'all',
                  }))
                }
                className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-600"
              >
                <option value="all">كافة المحافظات (3)</option>
                <option value="تكريت">محافظة تكريت</option>
                <option value="الأنبار">محافظة الأنبار</option>
                <option value="ديالى">محافظة ديالى</option>
              </select>
            ) : (
              <div className="min-h-[44px] sm:min-h-[38px] flex items-center px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-200 text-xs">
                محافظة {currentUser.province} (مقفلة)
              </div>
            )}
          </div>

          {/* Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">الفترة الزمنية</label>
            <select
              value={filters.dateFilter}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  dateFilter: e.target.value as typeof filters.dateFilter,
                }))
              }
              className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-600"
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
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">مدير المبيعات</label>
            <select
              value={filters.managerId}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, managerId: e.target.value }))
              }
              className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-600"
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
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">نوع المحل</label>
            <select
              value={filters.storeType || 'all'}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  storeType: e.target.value as StoreType | 'all',
                }))
              }
              className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-600"
            >
              <option value="all">كافة الأنواع</option>
              <option value="جملة">جملة</option>
              <option value="مفرد">مفرد</option>
              <option value="مول">مول</option>
            </select>
          </div>

          {/* Search query */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">بحث سريع</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="اسم المحل، المسؤول، المدير..."
                className="w-full min-h-[44px] sm:min-h-[38px] pr-8 pl-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-600"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid: 2x2 on Mobile, 4x1 on Laptop */}
      <section
        aria-label="المؤشرات الرئيسية"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums"
      >
        {/* KPI 1: Total Net Weight */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
          <div className="h-1 bg-indigo-700 dark:bg-indigo-500" />
          <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 leading-snug">
                إجمالي الوزن المجرد
              </span>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-slate-100 leading-none">
                {weightMetrics.primaryValue}
              </span>
              <span className="text-xs sm:text-sm font-black text-indigo-800 dark:text-indigo-300">
                {weightMetrics.primaryUnit}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <span>{weightMetrics.secondaryExact}</span>
              <span className="text-indigo-800 dark:text-indigo-300 hidden sm:inline">
                {formatNumber(avgWeightPerVisit, 1)} كغم/زيارة
              </span>
            </div>
          </div>
        </div>

        {/* KPI 2: Visits Count */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
          <div className="h-1 bg-emerald-700 dark:bg-emerald-500" />
          <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 leading-snug">
                زيارات الجرد الموثقة
              </span>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-slate-100 leading-none">
                {formatNumber(totalVisitsCount, 0)}
              </span>
              <span className="text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-300">زيارة</span>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400 leading-snug">
              مفرد {formatNumber(storeMix.counts['مفرد'], 0)} · جملة{' '}
              {formatNumber(storeMix.counts['جملة'], 0)} · مول{' '}
              {formatNumber(storeMix.counts['مول'], 0)}
            </div>
          </div>
        </div>

        {/* KPI 3: Unique Visited Stores */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
          <div className="h-1 bg-amber-600 dark:bg-amber-500" />
          <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 leading-snug">
                المحلات المزارة
              </span>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
                <Store className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-slate-100 leading-none">
                {formatNumber(uniqueShopsCount, 0)}
              </span>
              <span className="text-xs sm:text-sm font-black text-amber-800 dark:text-amber-300">محل</span>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2">
              <span>متوسط {formatNumber(avgItemsPerVisit, 0)} قطعة/زيارة</span>
              {storeMix.gradedCount > 0 && (
                <span className="text-amber-800 dark:text-amber-300 hidden sm:inline">
                  ممتاز: {formatNumber(storeMix.grades['ممتاز'], 0)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 4: Available & Unavailable Items Overview */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
          <div className="h-1 bg-violet-700 dark:bg-violet-500" />
          <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 leading-snug">
                إجمالي القطع
              </span>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-slate-100 leading-none">
                {formatNumber(totalItemsCount, 0)}
              </span>
              <span className="text-xs sm:text-sm font-black text-violet-800 dark:text-violet-300">قطعة</span>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] font-bold">
              <span className="text-emerald-800 dark:text-emerald-300">
                التوفر {formatNumber(availabilityRate, 0)}%
              </span>
              <span className="text-rose-700 dark:text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>نواقص {formatNumber(totalUnavailableCount, 0)}</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Analytics Layout: Categories & Sales Managers side-by-side on Laptop */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Category Inventory Weight Share (7 cols on Desktop) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-black text-sm sm:text-base text-slate-950 dark:text-slate-100">
                  توزيع الأصناف حسب الوزن والكمية
                </h2>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  اضغط على أي صنف لتصفية لوحة المتابعة حسب الصنف
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 tabular-nums">
              {filters.category && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, category: '' }))}
                  className="min-h-[32px] px-2.5 py-1 bg-indigo-700 text-white rounded-lg text-[11px] font-black cursor-pointer"
                >
                  إلغاء تحديد: {filters.category} ×
                </button>
              )}
              <span className="text-xs font-black text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-lg">
                {formatNumber(categoryStats.length, 0)} صنف
              </span>
            </div>
          </div>

          {categoryStats.length > 0 ? (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pl-0.5 tabular-nums">
              {categoryStats.map((cat, idx) => {
                const isSelected = filters.category === cat.category;
                return (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        category: isSelected ? '' : cat.category,
                      }))
                    }
                    className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 dark:border-indigo-400'
                        : 'bg-slate-50/70 dark:bg-slate-800/70 hover:bg-slate-100/80 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-black flex items-center justify-center shrink-0">
                          {formatNumber(idx + 1, 0)}
                        </span>
                        <span className="font-black text-xs sm:text-sm text-slate-950 dark:text-slate-100 truncate">
                          {cat.category}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <span className="font-black text-indigo-900 dark:text-indigo-300">
                          {formatNumber(cat.weightKg, 1)} كغم
                        </span>
                        <span className="text-slate-400 dark:text-slate-600">·</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {formatNumber(cat.qty, 0)} قطعة
                        </span>
                        <span className="w-11 text-left font-black text-slate-900 dark:text-slate-100">
                          {formatNumber(cat.share, 0)}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSelected ? 'bg-indigo-800 dark:bg-indigo-400' : 'bg-indigo-600 dark:bg-indigo-500'
                        }`}
                        style={{ width: `${Math.min(100, cat.share)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              لا توجد أصناف مطابقة لمعايير التصفية الحالية.
            </div>
          )}
        </div>

        {/* Sales Managers Performance Ranking (5 cols on Desktop) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-black text-sm sm:text-base text-slate-950 dark:text-slate-100">
                  {currentUser.role === 'sales_manager'
                    ? `أداء قطاع ${currentUser.province}`
                    : 'ترتيب مدراء المبيعات'}
                </h2>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  حسب إجمالي الأوزان المجردة والزيارات الميدانية
                </p>
              </div>
            </div>
            <span className="text-xs font-black text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg tabular-nums">
              {formatNumber(managerRankings.length, 0)} مدير
            </span>
          </div>

          {managerRankings.length > 0 ? (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pl-0.5 tabular-nums">
              {managerRankings.map((mgr, idx) => {
                const isSelectedMgr = filters.managerId === mgr.id;
                const isLeader = idx === 0 && mgr.weightKg > 0;
                return (
                  <button
                    key={mgr.id}
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        managerId: isSelectedMgr ? '' : mgr.id,
                      }))
                    }
                    className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelectedMgr
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 dark:border-indigo-400'
                        : 'bg-slate-50/70 dark:bg-slate-800/70 hover:bg-slate-100/80 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                            isLeader
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isLeader ? <Award className="w-4 h-4" /> : formatNumber(idx + 1, 0)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-black text-xs sm:text-sm text-slate-950 dark:text-slate-100 truncate">
                            {mgr.name}
                          </div>
                          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {mgr.province} · {formatNumber(mgr.visits, 0)} زيارة ·{' '}
                            {formatNumber(mgr.shopsCount, 0)} محل
                          </div>
                        </div>
                      </div>

                      <div className="text-left shrink-0">
                        <div className="font-black text-xs sm:text-sm text-indigo-900 dark:text-indigo-300">
                          {formatWeight(mgr.weightKg).text}
                        </div>
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {formatNumber(mgr.items, 0)} قطعة ·{' '}
                          <span className="text-rose-700 dark:text-rose-400">
                            نقص {formatNumber(mgr.unavailable, 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isLeader ? 'bg-amber-600 dark:bg-amber-500' : 'bg-indigo-700 dark:bg-indigo-500'
                        }`}
                        style={{ width: `${Math.min(100, mgr.relativeShare)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              لا توجد بيانات مدراء مبيعات متاحة.
            </div>
          )}
        </div>
      </section>

      {/* Cross-Province Comparison Section (Super Admin & SDA Manager) */}
      {canViewAllProvinces && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-black text-sm sm:text-base text-slate-950 dark:text-slate-100">
                  مقارنة أداء المحافظات (تكريت · الأنبار · ديالى)
                </h2>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  اضغط على بطاقة المحافظة لتصفية لوحة المتابعة أو استعراض حصتها من الوزن والزيارات
                </p>
              </div>
            </div>
            {filters.province !== 'all' && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, province: 'all' }))}
                className="min-h-[34px] px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-black cursor-pointer self-start sm:self-auto"
              >
                عرض كافة المحافظات
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 tabular-nums">
            {provinceStatistics.map((stat) => {
              const totalChecks = stat.availableItemsCount + stat.unavailableItemsCount;
              const availRatio =
                totalChecks > 0 ? (stat.availableItemsCount / totalChecks) * 100 : 100;
              const isSelectedProvince = filters.province === stat.province;

              return (
                <button
                  key={stat.province}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      province: isSelectedProvince ? 'all' : stat.province,
                    }))
                  }
                  className={`text-right rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${
                    isSelectedProvince
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/60 border-indigo-600 dark:border-indigo-400'
                      : 'bg-slate-50/70 dark:bg-slate-800/70 hover:bg-slate-100/70 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500'
                  }`}
                >
                  {/* Province Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                          isSelectedProvince
                            ? 'bg-indigo-700 text-white'
                            : 'bg-slate-900 dark:bg-slate-700 text-white'
                        }`}
                      >
                        {stat.province[0]}
                      </div>
                      <div>
                        <h3 className="font-black text-sm sm:text-base text-slate-950 dark:text-slate-100">
                          محافظة {stat.province}
                        </h3>
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {formatNumber(stat.shopsCount, 0)} محل ·{' '}
                          {formatNumber(stat.visitsCount, 0)} زيارة
                        </span>
                      </div>
                    </div>

                    <div className="text-left">
                      <div className="text-xs font-black text-indigo-900 dark:text-indigo-300">
                        {formatNumber(stat.weightShare, 1)}%
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">حصة الوزن</div>
                    </div>
                  </div>

                  {/* Key Metrics Mini-Grid */}
                  <div className="grid grid-cols-3 gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">الوزن</div>
                      <div className="text-xs font-black text-slate-950 dark:text-slate-100 mt-0.5">
                        {formatNumber(stat.weightKg, 0)} كغم
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">المتوفر</div>
                      <div className="text-xs font-black text-emerald-900 dark:text-emerald-300 mt-0.5">
                        {formatNumber(stat.availableItemsCount, 0)} قطعة
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-rose-700 dark:text-rose-400">النواقص</div>
                      <div className="text-xs font-black text-rose-900 dark:text-rose-300 mt-0.5">
                        {formatNumber(stat.unavailableItemsCount, 0)} صنف
                      </div>
                    </div>
                  </div>

                  {/* Progress Indicators */}
                  <div className="space-y-2 text-[11px] font-bold">
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>حصة الزيارات</span>
                        <span className="font-black text-indigo-900 dark:text-indigo-300">
                          {formatNumber(stat.visitShare, 1)}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-indigo-700 dark:bg-indigo-500 h-full rounded-full"
                          style={{ width: `${Math.min(100, stat.visitShare)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>مؤشر التوفر مقابل النقص</span>
                        <span className="font-black text-emerald-900 dark:text-emerald-300">
                          {formatNumber(availRatio, 0)}%
                        </span>
                      </div>
                      <div className="w-full bg-rose-200 dark:bg-rose-950/70 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-700 dark:bg-emerald-500 h-full rounded-full"
                          style={{ width: `${Math.min(100, availRatio)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Top Categories */}
                  {stat.topCategories.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-[11px] font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                      <span className="font-black text-slate-900 dark:text-slate-100">الأكثر حضوراً: </span>
                      {stat.topCategories
                        .map((c) => `${c.cat} (${formatNumber(c.qty, 0)})`)
                        .join(' · ')}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {hasMoreVisits && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadMoreVisits}
            className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-black text-indigo-700 dark:text-indigo-300 shadow-2xs cursor-pointer transition-colors"
          >
            تحميل زيارات أقدم ({formatNumber(scopedVisits.length, 0)} معروضة حالياً)
          </button>
        </div>
      )}

      {/* Mobile App (PWA) Installation Button at the bottom of Dashboard */}
      <PWAInstallButton />
    </div>
  );
};
