import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

const navItems = [
  { path: '/', label: 'لوحة التحكم', icon: '📊' },
  { path: '/pos', label: 'نقاط البيع', icon: '🛒' },
  { path: '/inventory', label: 'المستودع', icon: '📦' },
  { path: '/customers', label: 'العملاء', icon: '👥' },
  { path: '/users', label: 'المستخدمون', icon: '👤', roles: ['admin', 'sales_manager'] },
  { path: '/reports', label: 'التقارير', icon: '📈' },
]

export const Sidebar: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const userRole = localStorage.getItem('userRole') || 'rep'

  const filteredItems = navItems.filter(item =>
    !item.roles || item.roles.includes(userRole)
  )

  return (
    <aside
      className={`fixed inset-y-0 right-0 z-50 bg-slate-800 text-white transition-all duration-300 ${
        collapsed ? 'w-16' : 'w-64'
      } dark:bg-slate-900 border-l border-slate-700`}
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-700">
          <h1 className={`text-xl font-bold text-teal-400 transition-opacity duration-200 ${collapsed ? 'opacity-0' : ''}`}>
            كالة للمبيعات
          </h1>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 rounded-lg hover:bg-slate-700 transition-colors"
            aria-label={collapsed ? 'توسيع الشريط الجانبي' : 'طي الشريط الجانبي'}
          >
            {collapsed ? '→' : '←'}
          </button>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto px-2" role="navigation" aria-label="التنقل الرئيسي">
          <ul className="space-y-1">
            {filteredItems.map(item => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`flex items-center gap-3 px-3 py-3 rounded-lg transition-all duration-200 ${
                    location.pathname === item.path
                      ? 'bg-teal-600 text-white shadow-lg'
                      : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  <span className="text-xl flex-shrink-0">{item.icon}</span>
                  <span className={`font-medium transition-opacity duration-200 ${collapsed ? 'opacity-0 invisible' : ''}`}>
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="p-4 border-t border-slate-700">
          <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
            <div className="w-10 h-10 rounded-full bg-teal-500 flex items-center justify-center text-white font-bold">
              {localStorage.getItem('userName')?.charAt(0) || 'م'}
            </div>
            <div className={`transition-opacity duration-200 ${collapsed ? 'opacity-0 invisible absolute' : ''}`}>
              <p className="font-medium text-sm">{localStorage.getItem('userName') || 'مستخدم'}</p>
              <p className="text-xs text-slate-400 capitalize">
                {localStorage.getItem('userRole') || 'مندوب'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}