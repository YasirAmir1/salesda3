export interface Customer {
  id: string
  customerCode: string
  shopName: string
  arabicShopName?: string
  phone: string
  address?: string
  latitude?: number
  longitude?: number
  routeDays: string[]
  creditLimit: number
  balance: number
  governorate: string
  repId?: string
  repName?: string
  createdAt: Date
  updatedAt: Date
}

export interface CreateCustomerInput {
  customerCode: string
  shopName: string
  arabicShopName?: string
  phone: string
  address?: string
  latitude?: number
  longitude?: number
  routeDays?: string[]
  creditLimit?: number
  governorate: string
  repId?: string
  repName?: string
}
