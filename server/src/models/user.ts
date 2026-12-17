export interface User {
  id: string
  fullName: string
  username: string
  passwordHash: string
  role: 'admin' | 'sales_manager' | 'supervisor' | 'data_entry' | 'rep'
  governorate?: string
  supervisor?: string
  status: 'active' | 'inactive'
  createdAt: Date
  updatedAt: Date
}

export interface CreateUserInput {
  fullName: string
  username: string
  password: string
  role: User['role']
  governorate?: string
  supervisor?: string
  status?: User['status']
}
