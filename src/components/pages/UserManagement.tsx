import React, { useState } from 'react'

export const UserManagementPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({})

  const users = [
    { id: 1, fullName: 'أحمد محمد علي', username: 'ahmed.admin', role: 'admin', governorate: 'جميع المحافظات', supervisor: '-', status: 'active' },
    { id: 2, fullName: 'سارة إبراهيم', username: 'sara.manager', role: 'sales_manager', governorate: 'بغداد', supervisor: '-', status: 'active' },
    { id: 3, fullName: 'محمد حسن', username: 'mohamed.super', role: 'supervisor', governorate: 'البصرة', supervisor: 'سارة إبراهيم', status: 'active' },
    { id: 4, fullName: 'ليلى أحمد', username: 'layla.entry', role: 'data_entry', governorate: 'أربيل', supervisor: 'محمد حسن', status: 'active' },
    { id: 5, fullName: 'علي كريم', username: 'ali.rep', role: 'rep', governorate: 'بغداد', supervisor: 'محمد حسن', status: 'active' },
  ]

  const roleLabels: Record<string, string> = {
    admin: 'مدير عام',
    sales_manager: 'مدير مبيعات',
    supervisor: 'مشرف مبيعات',
    data_entry: 'مدخل بيانات',
    rep: 'مندوب مبيعات',
  }

  const roleColors: Record<string, string> = {
    admin: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    sales_manager: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    supervisor: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
    data_entry: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    rep: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  }

  const statusColors: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    inactive: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  }

  return (
    <div className="col-span-full space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white">إدارة المستخدمين</h2>
        <button className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg font-medium transition-colors">
          + إضافة مستخدم
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                {['الاسم الكامل', 'اسم المستخدم', 'كلمة المرور', 'الدور', 'المحافظة', 'المشرف', 'الحالة', 'الإجراءات'].map(h => (
                  <th key={h} className="px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {users.map(user => (
                <tr key={user.id}>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{user.fullName}</td>
                  <td className="px-4 py-3 font-mono text-sm text-slate-600 dark:text-slate-400">{user.username}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type={showPassword[user.username] ? 'text' : 'password'}
                        value="********"
                        readOnly
                        className="flex-1 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                      />
                      <button
                        onClick={() => setShowPassword(prev => ({ ...prev, [user.username]: !prev[user.username] }))}
                        className="p-1 text-slate-500 hover:text-teal-600 transition-colors"
                        aria-label={showPassword[user.username] ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      >
                        {showPassword[user.username] ? '🙈' : '👁️'}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${roleColors[user.role]}`}>
                      {roleLabels[user.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{user.governorate}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{user.supervisor}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[user.status]}`}>
                      {user.status === 'active' ? 'نشط' : 'غير نشط'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button className="p-2 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded transition-colors" title="تعديل">✏️</button>
                      <button className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors" title="حذف">🗑️</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}