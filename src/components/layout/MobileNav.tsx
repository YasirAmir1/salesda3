import React from 'react'
import { Link, useLocation } from 'react-router-dom'

const navItems = [
  { path: '/', label: 'الرئيسية', icon: '🏠' },
  { path: '/pos', label: 'نقاط البيع', icon: '🛒' },
  { path: '/inventory', label: 'المستودع', icon: '📦' },
  { path: '/customers', label: 'العملاء', icon: '👥' },
  { path: '/reports', label: 'التقارير', icon: '📈' },
]

export const MobileNav: React.FC = () => {
  const location = useLocation()
  const userRole = localStorage.getItem('userRole') || 'rep'

  const filteredItems = navItems.filter(item =>
    !item.path.includes('/users') || ['admin', 'sales_manager'].includes(userRole)
  )

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 shadow-lg"
      role="navigation"
      aria-label="التنقل السفلي"
    >
      <div className="grid grid-cols-5">
        {filteredItems.map(item => (
          <Link
            key={item.path}
            to={item.path}
            className={`flex flex-col items-center justify-center py-2 px-1 transition-all duration-200 ${
              location.pathname === item.path
                ? 'text-teal-600 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400'
            }`}
          >
            <span className="text-xl mb-1">{item.icon}</span>
            <span className="text-xs font-medium">{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  )
}