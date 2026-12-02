export interface MandiPurchaseItem {
  productId: string
  productName: string
  quantity: number
  unitLabel: string
  unitCost: number
  lineTotal: number
  allocatedCost: number
  landedUnitCost: number
}

export interface MandiPurchase {
  id: string
  supplier: string
  date: string
  items: MandiPurchaseItem[]
  transportCost: number
  additionalExpenses: number
  notes: string
  totalCost: number
  appliedToInventory: boolean
  clientRequestId?: string
  createdBy?: string
  createdByName?: string
  createdAt: string
}

export type StockMovementType =
  | 'mandi_purchase'
  | 'adjustment'
  | 'spoilage'
  | 'return'
  | 'order'
  | 'cancellation'

export interface StockMovement {
  id: string
  productId: string
  type: StockMovementType
  quantity: number
  unitCost: number
  note: string
  createdAt: string
}

export type ExpenseCategory =
  | 'transport'
  | 'packaging'
  | 'salaries'
  | 'rent'
  | 'utilities'
  | 'other'

export interface Expense {
  id: string
  date: string
  category: ExpenseCategory
  description: string
  amount: number
  createdAt: string
}

export interface ReportOverview {
  productSales: number
  deliveryFees: number
  /** Product sales plus delivery fees. This is sales, never profit. */
  grossSales: number
  /** Cost of goods sold, snapshotted from weighted-average cost at order time. */
  cogs: number
  grossProfit: number
  mandiPurchases: number
  expenses: number
  spoilageCost: number
  netProfit: number
  ordersDelivered: number
  unitsSold: number
  averageOrderValue: number
  /** True when at least one delivered line has no known purchase cost. */
  costsIncomplete: boolean
  ordersMissingCost: number
}

export interface MandiPurchaseInput {
  supplier: string
  date: string
  items: Array<{
    productId: string
    quantity: number
    unitCost: number
  }>
  transportCost: number
  additionalExpenses: number
  notes: string
  appliedToInventory: boolean
  clientRequestId?: string
}

export interface ExpenseInput {
  date: string
  category: ExpenseCategory
  description: string
  amount: number
}
