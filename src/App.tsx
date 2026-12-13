import React, { useEffect, useState } from 'react';
import { ActiveTab, Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { VisitLogger } from './components/VisitLogger';
import { ProductCatalog } from './components/ProductCatalog';
import { UsersManagement } from './components/UsersManagement';
import { LoginPage } from './components/LoginPage';
import { FieldVisitReportPage } from './components/FieldVisitReportPage';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CatalogRulesBanner } from './components/CatalogRulesBanner';

const MainAppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined') {
      const paramTab = new URLSearchParams(window.location.search).get('tab');
      if (
        paramTab === 'field_visit_report' ||
        paramTab === 'log_visit' ||
        paramTab === 'products' ||
        paramTab === 'users'
      ) {
        return paramTab;
      }
    }
    return 'dashboard';
  });
  const { currentUser, isLoadingAuth, isAuthenticated, isCatalogRulesPending } = useApp();

  useEffect(() => {
    const paramTab =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('tab')
        : null;
    if (
      paramTab === 'field_visit_report' ||
      paramTab === 'log_visit' ||
      paramTab === 'products' ||
      paramTab === 'users'
    ) {
      setActiveTab(paramTab as ActiveTab);
    } else {
      setActiveTab('dashboard');
    }
  }, [currentUser?.id]);

  if (isLoadingAuth) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 gap-3 transition-colors"
        dir="rtl"
      >
        <img
          src="/assets/aistudio/SDA_d8507cf2.JPG"
          alt="شعار SDA"
          className="w-12 h-12 rounded-xl object-cover shadow-sm animate-pulse border border-slate-200 dark:border-slate-700"
        />
        <div className="text-sm font-bold text-slate-600 dark:text-slate-300">جاري التحقق من حالة الحساب والاتصال السحابي...</div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-x-clip transition-colors" dir="rtl">
      {/* Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewVisit={() => setActiveTab('log_visit')}
      />

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-24 sm:pb-6">
        {currentUser.role === 'super_admin' && isCatalogRulesPending && <CatalogRulesBanner />}

        {activeTab === 'dashboard' && (
          <Dashboard onOpenNewVisit={() => setActiveTab('log_visit')} />
        )}

        {activeTab === 'log_visit' && (
          <VisitLogger onVisitSaved={() => setActiveTab('dashboard')} />
        )}

        {activeTab === 'field_visit_report' && <FieldVisitReportPage />}

        {activeTab === 'products' && <ProductCatalog />}

        {activeTab === 'users' && <UsersManagement />}
      </main>

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pt-4 pb-24 md:pb-4 text-xs text-slate-500 dark:text-slate-400 transition-colors">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-right">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              منطقة الجرد والزيارات الميدانية (SDA)
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="font-semibold text-indigo-700 dark:text-indigo-400">
              {currentUser.role === 'sales_manager'
                ? `قطاع محافظة ${currentUser.province}`
                : 'تكريت · الأنبار · ديالى'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-slate-400 dark:text-slate-500">
            <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">تصميم وبرمجة | المهندس ياسر عامر</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainAppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
