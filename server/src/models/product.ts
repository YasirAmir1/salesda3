export interface Product {
  id: string
  sku: string
  name: string
  arabicName?: string
  category: string
  price: number
  unit: 'piece' | 'carton'
  piecesPerCarton: number
  minStock: number
  stock: number
  imageUrl?: string
  governorate: string
  isUnlisted?: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CreateProductInput {
  sku: string
  name: string
  arabicName?: string
  category: string
  price: number
  unit: 'piece' | 'carton'
  piecesPerCarton: number
  minStock: number
  stock?: number
  imageUrl?: string
  governorate: string
  isUnlisted?: boolean
}
