export interface InvoiceItem {
  productId: string
  sku: string
  name: string
  arabicName?: string
  quantity: number
  unit: 'piece' | 'carton'
  unitPrice: number
  subtotal: number
  piecesPerCarton: number
}

export interface Invoice {
  id: string
  invoiceNumber: string
  customerId?: string
  customerName?: string
  items: InvoiceItem[]
  subtotal: number
  discount: number
  tax: number
  total: number
  paymentMethod: 'cash' | 'zain_cash' | 'mastercard' | 'bank_transfer'
  paymentStatus: 'paid' | 'partial' | 'unpaid'
  amountPaid: number
  governorate: string
  repId: string
  repName: string
  createdAt: Date
  updatedAt: Date
}

export interface CreateInvoiceInput {
  customerId?: string
  customerName?: string
  items: Omit<InvoiceItem, 'subtotal'>[]
  discount?: number
  tax?: number
  paymentMethod: Invoice['paymentMethod']
  amountPaid?: number
  governorate: string
  repId: string
  repName: string
}
