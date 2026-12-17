import React, { useState } from 'react'

export const ReportsPage: React.FC = () => {
  const [reportType, setReportType] = useState('sales')
  const [dateRange, setDateRange] = useState('today')

  const reportTypes = [
    { value: 'sales', label: 'تقرير المبيعات' },
    { value: 'inventory', label: 'تقرير المخزون' },
    { value: 'customers', label: 'تقرير العملاء' },
    { value: 'debts', label: 'تقرير الديون' },
    { value: 'targets', label: 'تقرير الأهداف' },
  ]

  const dateRanges = [
    { value: 'today', label: 'اليوم' },
    { value: 'week', label: 'هذا الأسبوع' },
    { value: 'month', label: 'هذا الشهر' },
    { value: 'quarter', label: 'هذا الربع' },
    { value: 'year', label: 'هذا العام' },
    { value: 'custom', label: 'مخصص' },
  ]

  return (
    <div className="col-span-full space-y-6">
      <h2 className="text-2xl font-bold text-slate-800 dark:text-white">التقارير</h2>

      <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-200 dark:border-slate-700">
        <div className="flex flex-wrap gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1">نوع التقرير</label>
            <select
              value={reportType}
              onChange={e => setReportType(e.target.value)}
              className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {reportTypes.map(rt => (
                <option key={rt.value} value={rt.value}>{rt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1">الفترة الزمنية</label>
            <select
              value={dateRange}
              onChange={e => setDateRange(e.target.value)}
              className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {dateRanges.map(dr => (
                <option key={dr.value} value={dr.value}>{dr.label}</option>
              ))}
            </select>
          </div>
          <button className="bg-teal-600 hover:bg-teal-700 text-white px-6 py-2 rounded-lg font-medium transition-colors mt-6">
            تصدير Excel
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-teal-50 dark:bg-teal-900/30 rounded-xl p-4 border border-teal-200 dark:border-teal-800">
            <p className="text-sm text-teal-700 dark:text-teal-300">إجمالي المبيعات</p>
            <p className="text-3xl font-bold text-teal-600 dark:text-teal-400">0 د.ع</p>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-900/30 rounded-xl p-4 border border-emerald-200 dark:border-emerald-800">
            <p className="text-sm text-emerald-700 dark:text-emerald-300">عدد الفواتير</p>
            <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">0</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
            <p className="text-sm text-slate-700 dark:text-slate-300">متوسط الفاتورة</p>
            <p className="text-3xl font-bold text-slate-600 dark:text-slate-400">0 د.ع</p>
          </div>
          <div className="bg-amber-50 dark:bg-amber-900/30 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
            <p className="text-sm text-amber-700 dark:text-amber-300">الديون المستحقة</p>
            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">0 د.ع</p>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-6 border border-slate-200 dark:border-slate-700 text-center">
          <p className="text-slate-600 dark:text-slate-400">اختر نوع التقرير والفترة الزمنية لعرض البيانات</p>
        </div>
      </div>
    </div>
  )
}