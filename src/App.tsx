import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ActiveTab, Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CatalogRulesBanner } from './components/CatalogRulesBanner';
import { DashboardSkeleton, ViewTabSkeleton } from './components/SkeletonLoaders';
import { buildPublicAssetUrl } from './utils/performanceUtils';

const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const VisitLogger = lazy(() =>
  import('./components/VisitLogger').then((m) => ({ default: m.VisitLogger }))
);
const FieldVisitReportPage = lazy(() =>
  import('./components/FieldVisitReportPage').then((m) => ({ default: m.FieldVisitReportPage }))
);
const ProductCatalog = lazy(() =>
  import('./components/ProductCatalog').then((m) => ({ default: m.ProductCatalog }))
);
const UsersManagement = lazy(() =>
  import('./components/UsersManagement').then((m) => ({ default: m.UsersManagement }))
);

const LOGO_URL = buildPublicAssetUrl('/assets/aistudio/SDA_d8507cf2.JPG');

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
        className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 transition-colors"
        dir="rtl"
      >
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_URL}
              alt="شعار SDA"
              className="w-11 h-11 rounded-xl object-cover shadow-sm animate-pulse border border-slate-200 dark:border-slate-700"
            />
            <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
              جاري التحقق من حالة الحساب والاتصال السحابي...
            </div>
          </div>
          <DashboardSkeleton />
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <LoginPage />;
  }

  const fallbackVariant =
    activeTab === 'dashboard' ? 'dashboard' : activeTab === 'products' ? 'catalog' : 'form';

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

        <Suspense fallback={<ViewTabSkeleton variant={fallbackVariant} />}>
          {activeTab === 'dashboard' && (
            <Dashboard onOpenNewVisit={() => setActiveTab('log_visit')} />
          )}

          {activeTab === 'log_visit' && (
            <VisitLogger onVisitSaved={() => setActiveTab('dashboard')} />
          )}

          {activeTab === 'field_visit_report' && <FieldVisitReportPage />}

          {activeTab === 'products' && <ProductCatalog />}

          {activeTab === 'users' && <UsersManagement />}
        </Suspense>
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
