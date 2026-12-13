import React from 'react';
import {
  BarChart3,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  Package,
  PlusCircle,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export type ActiveTab =
  | 'dashboard'
  | 'log_visit'
  | 'field_visit_report'
  | 'reports'
  | 'products'
  | 'users';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenNewVisit: () => void;
}

export const Header: React.FC<Props> = ({ activeTab, setActiveTab }) => {
  const { currentUser, logout } = useApp();

  if (!currentUser) return null;

  const getRoleBadge = () => {
    if (currentUser.role === 'super_admin') {
      return {
        label: 'مدير التطبيق',
        color: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    }
    if (currentUser.role === 'sda_manager') {
      return {
        label: 'مدير مبيعات SDA',
        color: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      };
    }
    return {
      label: `فرع ${currentUser.province}`,
      color: 'bg-blue-100 text-blue-900 border-blue-300',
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
  const navColsCount = (isSuperAdmin ? 1 : 0) + (isYasserAdmin ? 1 : 0) + 4;

  return (
    <>
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 lg:gap-3 h-[52px] md:h-16 min-w-0">
            {/* Zone 1: Brand wordmark with SDA tag */}
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/SDA_d8507cf2.JPG"
                alt="شعار SDA"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover shadow-xs border border-slate-200 shrink-0"
              />
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="text-right hover:text-indigo-600 transition-colors min-w-0 cursor-pointer"
              >
                <div className="text-xs sm:text-sm lg:text-base font-black tracking-tight text-slate-900 truncate">
                  منطقة زيارات وجرد SDA
                </div>
                <div className="text-[10px] text-slate-500 font-medium truncate">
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
                    ? 'bg-indigo-50 text-indigo-700 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold'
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
                    ? 'bg-indigo-50 text-indigo-700 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 text-indigo-600" />
                <span>التقرير الميداني</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'reports'
                    ? 'bg-indigo-50 text-indigo-700 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>تقارير الزبائن</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'products'
                    ? 'bg-indigo-50 text-indigo-700 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{usersTabLabel}</span>
                </button>
              )}
            </nav>

            {/* Zone 3: Active User Badge & Logout */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="flex items-center gap-1.5 px-2.5 min-h-[38px] md:min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-right shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div className="hidden sm:block text-right">
                    <div className="text-xs font-bold text-slate-900 truncate max-w-[115px]">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-slate-500 whitespace-nowrap">{roleBadge.label}</div>
                  </div>
                  <span className="sm:hidden text-xs font-bold text-indigo-700 whitespace-nowrap">
                    {currentUser.name.split(' ')[0]}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 min-h-[38px] md:min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 text-right shrink-0">
                  <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div className="hidden sm:block text-right">
                    <div className="text-xs font-bold text-slate-900 truncate max-w-[115px]">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-slate-500 whitespace-nowrap">{roleBadge.label}</div>
                  </div>
                  <span className="sm:hidden text-xs font-bold text-indigo-700 whitespace-nowrap">
                    {currentUser.name.split(' ')[0]}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={logout}
                title="تسجيل الخروج"
                aria-label="تسجيل الخروج"
                className="flex items-center justify-center gap-1 min-w-[38px] min-h-[38px] md:min-h-[36px] px-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] flex items-stretch h-[60px] pb-safe"
      >
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'dashboard'
              ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
              : 'text-slate-500 font-semibold hover:text-slate-800'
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
                ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
                : 'text-slate-600 font-bold hover:text-indigo-700'
            }`}
          >
            <PlusCircle className="w-[19px] h-[19px] shrink-0 text-indigo-600" />
            <span className="text-[10px] leading-none truncate">زيارة</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('field_visit_report')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'field_visit_report'
              ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
              : 'text-slate-500 font-semibold hover:text-slate-800'
          }`}
        >
          <ClipboardList className="w-[19px] h-[19px] shrink-0" />
          <span className="text-[10px] leading-none truncate">الميداني</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'reports'
              ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
              : 'text-slate-500 font-semibold hover:text-slate-800'
          }`}
        >
          <FileSpreadsheet className="w-[19px] h-[19px] shrink-0 text-emerald-600" />
          <span className="text-[10px] leading-none truncate">الزبائن</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`flex-1 min-w-0 py-1 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'products'
              ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
              : 'text-slate-500 font-semibold hover:text-slate-800'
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
                ? 'text-indigo-700 font-black bg-indigo-50/80 border-t-2 border-indigo-600'
                : 'text-slate-500 font-semibold hover:text-slate-800'
            }`}
          >
            <Users className="w-[19px] h-[19px] shrink-0" />
            <span className="text-[10px] leading-none truncate">الحسابات</span>
          </button>
        )}
      </nav>
    </>
  );
};
