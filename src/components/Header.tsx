import React from 'react';
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  LogOut,
  Moon,
  Package,
  PlusCircle,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTodayLocalYYYYMMDD } from '../utils/formatters';
import { buildPublicAssetUrl } from '../utils/performanceUtils';

export type ActiveTab =
  | 'dashboard'
  | 'log_visit'
  | 'field_visit_report'
  | 'products'
  | 'users';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenNewVisit: () => void;
}

export const Header: React.FC<Props> = React.memo(({ activeTab, setActiveTab }) => {
  const { currentUser, logout, theme, toggleTheme } = useApp();

  if (!currentUser) return null;

  const todayDate = getTodayLocalYYYYMMDD();

  const getRoleBadge = () => {
    if (currentUser.role === 'super_admin') {
      return {
        label: 'مدير التطبيق',
        color: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
      };
    }
    if (currentUser.role === 'sda_manager') {
      return {
        label: 'مدير مبيعات SDA',
        color: 'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
      };
    }
    return {
      label: `فرع ${currentUser.province}`,
      color: 'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
    };
  };

  const roleBadge = getRoleBadge();

  const usersTabLabel =
    currentUser.role === 'super_admin'
      ? 'الحسابات والمدراء'
      : currentUser.role === 'sda_manager'
        ? 'مدراء الأفرع'
        : 'حسابي';

  const isSuperAdmin = currentUser.role === 'super_admin';
  const isYasserAdmin = currentUser.username.toLowerCase() === 'yasser.amer';

  return (
    <>
      <header className="no-print sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs transition-colors">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 lg:gap-3 h-[54px] md:h-16 min-w-0">
            {/* Zone 1: Brand wordmark with SDA tag */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <img
                src={buildPublicAssetUrl('/assets/aistudio/SDA_d8507cf2.JPG')}
                alt="شعار SDA"
                decoding="async"
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg object-cover shadow-xs border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="text-right hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors min-w-0 cursor-pointer"
              >
                <div className="text-[11px] sm:text-sm lg:text-base font-black tracking-tight text-slate-900 dark:text-slate-100 truncate max-w-[96px] sm:max-w-none">
                  منطقة زيارات وجرد SDA
                </div>
                <div className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                  {currentUser.role === 'sales_manager'
                    ? `قطاع محافظة ${currentUser.province}`
                    : 'تكريت · الأنبار · ديالى'}
                </div>
              </button>
            </div>

            {/* Zone 2: Desktop Navigation Links */}
            <nav className="hidden md:flex items-center justify-center gap-0.5 lg:gap-1 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>لوحة المتابعة</span>
              </button>

              {currentUser.username.toLowerCase() === 'yasser.amer' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('log_visit')}
                  className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'log_visit'
                      ? 'bg-indigo-600 text-white font-bold shadow-xs'
                      : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 font-bold'
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>تسجيل زيارة</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('field_visit_report')}
                className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'field_visit_report'
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>التقرير الميداني</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'products'
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>كتالوج الأصناف</span>
              </button>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'users'
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{usersTabLabel}</span>
                </button>
              )}
            </nav>

            {/* Zone 3: Today's Date Box, Light/Dark Switcher, Active User Badge & Logout */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* Today Date Box + Adjacent Light/Dark Mode Toggle */}
              <div
                title={`تاريخ اليوم: ${todayDate}`}
                aria-label={`تاريخ اليوم ${todayDate}`}
                className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[38px] md:min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-[10.5px] sm:text-xs font-bold tabular-nums whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{todayDate}</span>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
                aria-label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
                className="flex items-center justify-center gap-1 min-w-[38px] min-h-[38px] md:min-h-[36px] px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 shrink-0" />
                    <span className="hidden xl:inline">فاتح</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0 text-indigo-700" />
                    <span className="hidden xl:inline">داكن</span>
                  </>
                )}
              </button>

              {isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[38px] md:min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-right shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="hidden sm:block text-right">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate max-w-[110px]">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{roleBadge.label}</div>
                  </div>
                  <span className="sm:hidden text-[11px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                    {currentUser.name.split(' ')[0]}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[38px] md:min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-right shrink-0">
                  <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="hidden sm:block text-right">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate max-w-[110px]">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{roleBadge.label}</div>
                  </div>
                  <span className="sm:hidden text-[11px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                    {currentUser.name.split(' ')[0]}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={logout}
                title="تسجيل الخروج"
                aria-label="تسجيل الخروج"
                className="flex items-center justify-center gap-1 min-w-[38px] min-h-[38px] md:min-h-[36px] px-2 sm:px-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-200 dark:border-rose-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="التنقل الرئيسي للجوال"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] flex items-stretch h-[60px] pb-safe transition-colors"
      >
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'dashboard'
              ? 'text-indigo-700 dark:text-indigo-300 font-black bg-indigo-50/80 dark:bg-indigo-950/70 border-t-2 border-indigo-600 dark:border-indigo-400'
              : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-[19px] h-[19px] shrink-0" />
          <span className="text-[10px] leading-none truncate">الرئيسية</span>
        </button>

        {isYasserAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('log_visit')}
            className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'log_visit'
                ? 'text-indigo-700 dark:text-indigo-300 font-black bg-indigo-50/80 dark:bg-indigo-950/70 border-t-2 border-indigo-600 dark:border-indigo-400'
                : 'text-slate-600 dark:text-slate-400 font-bold hover:text-indigo-700 dark:hover:text-indigo-300'
            }`}
          >
            <PlusCircle className="w-[19px] h-[19px] shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span className="text-[10px] leading-none truncate">زيارة</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('field_visit_report')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'field_visit_report'
              ? 'text-indigo-700 dark:text-indigo-300 font-black bg-indigo-50/80 dark:bg-indigo-950/70 border-t-2 border-indigo-600 dark:border-indigo-400'
              : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <ClipboardList className="w-[19px] h-[19px] shrink-0" />
          <span className="text-[10px] leading-none truncate">الميداني</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'products'
              ? 'text-indigo-700 dark:text-indigo-300 font-black bg-indigo-50/80 dark:bg-indigo-950/70 border-t-2 border-indigo-600 dark:border-indigo-400'
              : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Package className="w-[19px] h-[19px] shrink-0" />
          <span className="text-[10px] leading-none truncate">الأصناف</span>
        </button>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'text-indigo-700 dark:text-indigo-300 font-black bg-indigo-50/80 dark:bg-indigo-950/70 border-t-2 border-indigo-600 dark:border-indigo-400'
                : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-[19px] h-[19px] shrink-0" />
            <span className="text-[10px] leading-none truncate">الحسابات</span>
          </button>
        )}
      </nav>
    </>
  );
});
Header.displayName = 'Header';

