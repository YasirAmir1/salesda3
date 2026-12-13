import React, { useEffect, useState } from 'react';
import { ActiveTab, Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { VisitLogger } from './components/VisitLogger';
import { ReportsCenter } from './components/ReportsCenter';
import { ProductCatalog } from './components/ProductCatalog';
import { UsersManagement } from './components/UsersManagement';
import { LoginPage } from './components/LoginPage';
import { FieldVisitReportPage } from './components/FieldVisitReportPage';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';

const MainAppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedReportCustomer, setSelectedReportCustomer] = useState<string>('');
  const { currentUser, isLoadingAuth, isAuthenticated } = useApp();

  useEffect(() => {
    setActiveTab('dashboard');
    setSelectedReportCustomer('');
  }, [currentUser?.id]);

  if (isLoadingAuth) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-700 gap-3"
        dir="rtl"
      >
        <img
          src="/assets/aistudio/SDA_d8507cf2.JPG"
          alt="شعار SDA"
          className="w-12 h-12 rounded-xl object-cover shadow-sm animate-pulse border border-slate-200"
        />
        <div className="text-sm font-bold text-slate-600">جاري التحقق من حالة الحساب والاتصال السحابي...</div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <LoginPage />;
  }

  const handleOpenCustomerReport = (customerName?: string) => {
    if (customerName) {
      setSelectedReportCustomer(customerName);
    }
    setActiveTab('reports');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans overflow-x-clip" dir="rtl">
      {/* Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewVisit={() => setActiveTab('log_visit')}
      />

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-24 sm:pb-6">
        {activeTab === 'dashboard' && (
          <Dashboard
            onOpenNewVisit={() => setActiveTab('log_visit')}
            onOpenReports={(customerName) => handleOpenCustomerReport(customerName)}
          />
        )}

        {activeTab === 'log_visit' && (
          <VisitLogger onVisitSaved={() => setActiveTab('dashboard')} />
        )}

        {activeTab === 'field_visit_report' && <FieldVisitReportPage />}

        {activeTab === 'reports' && (
          <ReportsCenter initialCustomerName={selectedReportCustomer} />
        )}

        {activeTab === 'products' && <ProductCatalog />}

        {activeTab === 'users' && <UsersManagement />}
      </main>

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-slate-200 bg-white pt-4 pb-24 md:pb-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-right">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
            <span className="font-bold text-slate-700">
              منطقة الجرد والزيارات الميدانية (SDA)
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="font-semibold text-indigo-700">
              {currentUser.role === 'sales_manager'
                ? `قطاع محافظة ${currentUser.province}`
                : 'تكريت · الأنبار · ديالى'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-slate-400">
            <span className="text-[11px] font-bold text-indigo-700">تصميم وبرمجة | المهندس ياسر عامر</span>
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
