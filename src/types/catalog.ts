export type ProductUnit = 'kg' | 'piece' | 'bunch' | 'pack'

export interface Category {
  id: string
  slug: string
  name: string
  hindiName: string
  description: string
  image: string
  accent: string
}

export interface Product {
  id: string
  slug: string
  name: string
  hindiName: string
  categoryId: string
  description: string
  image: string
  price: number
  mrp?: number
  unit: ProductUnit
  unitLabel: string
  step: number
  minOrderQty: number
  stockQty: number
  lowStockThreshold: number
  avgCost: number
  isAvailable: boolean
  isFeatured: boolean
  isArchived: boolean
  origin: string
  storageTip: string
  createdAt: string
  updatedAt: string
}

export interface CartLine {
  productId: string
  quantity: number
}

export type ProductInput = Omit<
  Product,
  'id' | 'slug' | 'createdAt' | 'updatedAt' | 'isArchived' | 'avgCost'
>
