import React, { useState } from 'react'

export const InventoryPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [showAddModal, setShowAddModal] = useState(false)

  const categories = ['all', 'مشروبات', 'معلبات', 'منظفات', 'ألبان', 'مخبوزات']
  const products = [
    { id: 1, sku: 'PRD-001', name: 'كوكا كولا', arabicName: 'كوكا كولا', category: 'مشروبات', price: 1500, unit: 'قطعة', piecesPerCarton: 24, stock: 100, minStock: 10, governorate: 'بغداد' },
    { id: 2, sku: 'PRD-002', name: 'بيبسي', arabicName: 'بيبسي', category: 'مشروبات', price: 1500, unit: 'قطعة', piecesPerCarton: 24, stock: 80, minStock: 10, governorate: 'بغداد' },
    { id: 3, sku: 'PRD-003', name: 'تين كرتون', arabicName: 'تين كرتون', category: 'معلبات', price: 12000, unit: 'كرتون', piecesPerCarton: 1, stock: 50, minStock: 5, governorate: 'البصرة' },
    { id: 4, sku: 'PRD-004', name: 'أبواص', arabicName: 'أبواص', category: 'معلبات', price: 2500, unit: 'قطعة', piecesPerCarton: 24, stock: 200, minStock: 20, governorate: 'أربيل' },
  ]

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         p.arabicName?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory
    return matchesSearch && matchesCategory
  })

  return (
    <div className="col-span-full space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white">المستودع</h2>
        <button
          onClick={() => setShowAddModal(true)}
          className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          + إضافة منتج
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="البحث بالاسم أو SKU..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat === 'all' ? 'جميع الفئات' : cat}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                {['الصورة', 'SKU', 'الاسم', 'الفئة', 'السعر', 'الوحدة', 'المخزون', 'الحد الأدنى', 'المحافظة', 'الإجراءات'].map(h => (
                  <th key={h} className="px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredProducts.map(product => (
                <tr key={product.id} className={product.stock <= product.minStock ? 'bg-red-50 dark:bg-red-900/20' : ''}>
                  <td className="px-4 py-3">
                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-700 rounded-lg flex items-center justify-center">
                      <span className="text-2xl">📦</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-sm text-slate-600 dark:text-slate-400">{product.sku}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{product.arabicName || product.name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{product.category}</td>
                  <td className="px-4 py-3 font-medium text-teal-600 dark:text-teal-400">
                    {product.price.toLocaleString('en-US')} د.ع
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{product.unit}</td>
                  <td className="px-4 py-3">
                    <span className={`font-medium ${product.stock <= product.minStock ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-white'}`}>
                      {product.stock}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{product.minStock}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{product.governorate}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button className="p-2 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded transition-colors" title="تعديل">
                        ✏️
                      </button>
                      <button className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors" title="حذف">
                        🗑️
                      </button>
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