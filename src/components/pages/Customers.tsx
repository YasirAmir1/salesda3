import React, { useState } from 'react'

export const CustomersPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')

  const customers = [
    { id: 1, code: 'CUST-001', shopName: 'سوق الخير', phone: '07701234567', address: 'بغداد - الكرادة', creditLimit: 5000000, balance: 1200000, governorate: 'بغداد', routeDays: ['الأحد', 'الأربعاء'] },
    { id: 2, code: 'CUST-002', shopName: 'محل البركة', phone: '07801234567', address: 'البصرة - المعقل', creditLimit: 3000000, balance: 800000, governorate: 'البصرة', routeDays: ['الاثنين', 'الخميس'] },
    { id: 3, code: 'CUST-003', shopName: 'سوق السلام', phone: '07901234567', address: 'أربيل - عنكاوا', creditLimit: 10000000, balance: 0, governorate: 'أربيل', routeDays: ['الثلاثاء', 'السبت'] },
  ]

  const filteredCustomers = customers.filter(c =>
    c.shopName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.phone.includes(searchTerm)
  )

  return (
    <div className="col-span-full space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white">العملاء</h2>
        <button className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg font-medium transition-colors">
          + إضافة عميل
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700">
          <input
            type="text"
            placeholder="البحث بالاسم أو الكود أو الهاتف..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full max-w-md px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                {['الكود', 'اسم المحل', 'الهاتف', 'العنوان', 'حد الائتمان', 'الرصيد', 'المحافظة', 'أيام الزيارة', 'الإجراءات'].map(h => (
                  <th key={h} className="px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredCustomers.map(customer => (
                <tr key={customer.id}>
                  <td className="px-4 py-3 font-mono text-sm text-slate-600 dark:text-slate-400">{customer.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{customer.shopName}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{customer.phone}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{customer.address}</td>
                  <td className="px-4 py-3 text-teal-600 dark:text-teal-400">
                    {customer.creditLimit.toLocaleString('en-US')} د.ع
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <span className={customer.balance > 0 ? 'text-red-600' : 'text-emerald-600'}>
                      {customer.balance.toLocaleString('en-US')} د.ع
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{customer.governorate}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-teal-50 dark:bg-teal-900/30 rounded-full text-teal-700 dark:text-teal-300 text-xs">
                      {customer.routeDays.join('، ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button className="p-2 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded transition-colors" title="تعديل">✏️</button>
                      <button className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded transition-colors" title="تسديد">💰</button>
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