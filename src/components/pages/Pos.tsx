import React, { useState } from 'react'

export const PosPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [cart, setCart] = useState<Array<{ product: any; quantity: number }>>([])

  const categories = ['all', 'مشروبات', 'معلبات', 'منظفات', 'ألبان', 'مخبوزات']
  const products = [
    { id: 1, sku: 'PRD-001', name: 'كوكا كولا', arabicName: 'كوكا كولا', category: 'مشروبات', price: 1500, unit: 'قطعة', stock: 100 },
    { id: 2, sku: 'PRD-002', name: 'بيبسي', arabicName: 'بيبسي', category: 'مشروبات', price: 1500, unit: 'قطعة', stock: 80 },
    { id: 3, sku: 'PRD-003', name: 'تين كرتون', arabicName: 'تين كرتون', category: 'معلبات', price: 12000, unit: 'كرتون', stock: 50 },
    { id: 4, sku: 'PRD-004', name: 'أبواص', arabicName: 'أبواص', category: 'معلبات', price: 2500, unit: 'قطعة', stock: 200 },
  ]

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         p.arabicName?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory
    return matchesSearch && matchesCategory
  })

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const tax = subtotal * 0.14
  const total = subtotal + tax

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id)
      if (existing) {
        return prev.map(item => item.product.id === product.id
          ? { ...item, quantity: item.quantity + 1 }
          : item)
      }
      return [...prev, { product, quantity: 1 }]
    })
  }

  return (
    <div className="col-span-full space-y-6">
      <h2 className="text-2xl font-bold text-slate-800 dark:text-white">نقاط البيع (POS)</h2>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex gap-4 mb-4 flex-wrap">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
              {filteredProducts.map(product => (
                <button
                  key={product.id}
                  onClick={() => addToCart(product)}
                  disabled={product.stock === 0}
                  className={`p-4 border-2 rounded-xl text-right transition-all ${
                    product.stock === 0
                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 opacity-50 cursor-not-allowed'
                      : 'border-slate-200 dark:border-slate-700 hover:border-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/20'
                  }`}
                >
                  <p className="font-medium text-slate-800 dark:text-white">{product.arabicName || product.name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">SKU: {product.sku}</p>
                  <p className="text-lg font-bold text-teal-600 dark:text-teal-400 mt-1">
                    {product.price.toLocaleString('en-US')} د.ع
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    مخزون: {product.stock} {product.unit}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-200 dark:border-slate-700">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">السلة</h3>
            {cart.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400 text-center py-8">السلة فارغة</p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {cart.map((item, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                    <div className="flex-1 text-right">
                      <p className="font-medium text-slate-800 dark:text-white">{item.product.arabicName || item.product.name}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {item.quantity} × {item.product.price.toLocaleString('en-US')} د.ع
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCart(prev => prev.filter((_, idx) => idx !== i))}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="space-y-3 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">المجموع الفرعي</span>
                <span className="font-medium">{subtotal.toLocaleString('en-US')} د.ع</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">الضريبة (14%)</span>
                <span className="font-medium">{tax.toLocaleString('en-US')} د.ع</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-3">
                <span className="text-lg font-bold text-slate-800 dark:text-white">الإجمالي</span>
                <span className="text-lg font-bold text-teal-600 dark:text-teal-400">
                  {total.toLocaleString('en-US')} د.ع
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <select className="w-full px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white">
                <option value="cash">نقدي</option>
                <option value="zain_cash">زين كاش</option>
                <option value="mastercard">ماستر كارد</option>
                <option value="bank_transfer">تحويل مصرفي</option>
              </select>
              <button
                disabled={cart.length === 0}
                className="w-full bg-teal-600 hover:bg-teal-700 text-white py-3 rounded-lg font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                إتمام الدفع
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}