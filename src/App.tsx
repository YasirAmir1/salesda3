import React from 'react'
import { Sidebar } from '@/components/layout/Sidebar'
import { MobileNav } from '@/components/layout/MobileNav'
import { DashboardPage } from '@/components/pages/Dashboard'
import { PosPage } from '@/components/pages/Pos'
import { InventoryPage } from '@/components/pages/Inventory'
import { CustomersPage } from '@/components/pages/Customers'
import { UserManagementPage } from '@/components/pages/UserManagement'
import { ReportsPage } from '@/components/pages/Reports'
import { auth } from '@/context/AuthContext'
import { useEffect } from 'react'

function App() {
  useEffect(() => {
    const checkAuth = async () => {
      const user = await auth.getCurrentUser()
      if (!user) {
        window.location.href = '/login'
      }
    }
    checkAuth()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      <Sidebar />
      <main className="flex-1 p-6 overflow-x-auto">
        <nav className="mb-4">
          <button 
            onClick={() => window.location.href = '/'}
            className="inline-flex items-center px-4 py-2 border border-teal-400 text-teal-600 rounded-md hover:bg-teal-50 dark:hover:bg-teal-900 dark:text-teal-400"
          >
            ← العودة للوحة التحكم
          </button>
        </nav>
        
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <DashboardPage />
          <PosPage />
          <InventoryPage />
          <CustomersPage />
          <UserManagementPage />
          <ReportsPage />
        </div>
      </main>
      
      <MobileNav />
    </div>
  )
}

export default App
