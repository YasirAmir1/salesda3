import React from 'react'

export const DashboardPage: React.FC = () => {
  const stats = [
    { label: 'إجمالي المبيعات اليوم', value: '0 د.ع', icon: '💰', color: 'teal' },
    { label: 'الطلبات المكتملة', value: '0', icon: '✅', color: 'emerald' },
    { label: 'منتجات منخفضة المخزون', value: '0', icon: '⚠️', color: 'amber' },
    { label: 'المندوبون النشطون', value: '0', icon: '👥', color: 'slate' },
  ]

  return (
    <div className="col-span-full">
      <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6">لوحة التحكم</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <div
            key={i}
            className={`bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-700 ${
              stat.color === 'teal' && 'border-l-4 border-teal-500'
            } ${stat.color === 'emerald' && 'border-l-4 border-emerald-500'}
            ${stat.color === 'amber' && 'border-l-4 border-amber-500'}
            ${stat.color === 'slate' && 'border-l-4 border-slate-500'}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">{stat.label}</p>
                <p className="text-2xl font-bold text-slate-800 dark:text-white">{stat.value}</p>
              </div>
              <span className="text-3xl">{stat.icon}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}