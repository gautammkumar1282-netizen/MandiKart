import type {
  DeliveryEmployee,
  Order,
  OrderStatus,
  PayModel,
  PaymentMethod,
  Product,
  ReportOverview,
  StockMovement,
  StoreSettings,
} from '../types'
import { fromPaise, lineTotalPaise, sumPaise, toPaise } from './money'
import { isWithinRange, startOfDay } from './utils'

export const ORDER_STATUS_FLOW: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'cancelled'],
  picked_up: ['out_for_delivery'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Order placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  assigned: 'Rider assigned',
  picked_up: 'Picked up',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const PAYMENT_STATUS_LABELS = {
  pending: 'Payment pending',
  paid: 'Paid',
  refund_pending: 'Refund pending',
  refunded: 'Refunded',
} as const

export const PAYMENT_METHOD_LABELS: Record<
  PaymentMethod,
  { label: string; short: string; description: string }
> = {
  razorpay: {
    label: 'UPI / card / netbanking',
    short: 'Online',
    description: 'Secure online payment through Razorpay. The order is confirmed after payment succeeds.',
  },
  upi: {
    label: 'UPI (manual transfer)',
    short: 'UPI',
    description: 'Pay the store UPI ID directly. The store verifies the transfer manually.',
  },
  cod: {
    label: 'Cash on delivery',
    short: 'Cash',
    description: 'Pay the rider in cash when the order arrives.',
  },
}

export function paymentMethodLabel(method: PaymentMethod, short = false): string {
  return short ? PAYMENT_METHOD_LABELS[method].short : PAYMENT_METHOD_LABELS[method].label
}

export function isOnlinePayment(method: PaymentMethod): boolean {
  return method !== 'cod'
}

export const PAY_MODEL_INFO: Record<
  PayModel,
  { label: string; description: string; unit: string }
> = {
  per_delivery: {
    label: 'Per delivery',
    description: 'Earns a fixed amount for every completed delivery.',
    unit: 'per delivery',
  },
  fixed_salary: {
    label: 'Fixed monthly salary',
    description: 'Receives a fixed monthly salary, shown for the current month.',
    unit: 'per month',
  },
  commission: {
    label: 'Commission',
    description: 'Earns a percentage of the product value of completed deliveries.',
    unit: '% of order value',
  },
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_FLOW[from].includes(to)
}

export function calculateDeliveryFee(subtotal: number, settings: StoreSettings): number {
  return subtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryFee
}

export function amountUntilFreeDelivery(
  subtotal: number,
  settings: StoreSettings,
): number {
  if (subtotal <= 0) return settings.freeDeliveryThreshold
  return Math.max(0, settings.freeDeliveryThreshold - subtotal)
}

export function isServiceable(pincode: string, settings: StoreSettings): boolean {
  return settings.serviceablePincodes.includes(pincode.trim())
}

export function orderTotal(subtotal: number, settings: StoreSettings): number {
  return subtotal + calculateDeliveryFee(subtotal, settings)
}

export function getActiveOrders(orders: Order[]): Order[] {
  return orders.filter((order) =>
    ['placed', 'confirmed', 'packed', 'assigned', 'picked_up', 'out_for_delivery'].includes(
      order.status,
    ),
  )
}

export function getTodaysOrders(orders: Order[]): Order[] {
  const today = startOfDay(new Date()).getTime()
  return orders.filter((order) => startOfDay(order.createdAt).getTime() === today)
}

export function calculateEmployeeEarnings(
  employee: DeliveryEmployee,
  orders: Order[],
  from: string,
  to: string,
): { amount: number; deliveredCount: number; formula: string } {
  const delivered = orders.filter(
    (order) =>
      order.assignedTo === employee.id &&
      order.status === 'delivered' &&
      isWithinRange(order.createdAt, from, to),
  )

  const deliveredCount = delivered.length
  const productValue = delivered.reduce((sum, order) => sum + order.subtotal, 0)

  if (employee.payModel === 'fixed_salary') {
    return {
      amount: employee.payRate,
      deliveredCount,
      formula: 'Fixed monthly salary configured by the store.',
    }
  }
  if (employee.payModel === 'commission') {
    const amount = Math.round((productValue * employee.payRate) / 100)
    return {
      amount,
      deliveredCount,
      formula: `${employee.payRate}% of ${formatEarningsBase(productValue)} in delivered product value.`,
    }
  }
  return {
    amount: deliveredCount * employee.payRate,
    deliveredCount,
    formula: `${deliveredCount} deliveries × ₹${employee.payRate} per delivery.`,
  }
}

function formatEarningsBase(value: number): string {
  return `₹${new Intl.NumberFormat('en-IN').format(value)}`
}

export interface ReportInputs {
  /** Cash spent on mandi purchases in the period (inventory purchases, not COGS). */
  mandiPurchases: number
  /** Recorded operating expenses such as rent, salaries and transport. */
  expenses: number
  /** Cost of stock written off as spoilage in the period. */
  spoilageCost: number
}

/**
 * Report maths. Gross sales and profit are deliberately separate:
 *
 *   gross sales = product sales + delivery fees
 *   COGS        = snapshotted cost of the items actually delivered
 *   gross profit= product sales - COGS
 *   net profit  = gross profit + delivery fees - expenses - spoilage
 *
 * Mandi purchases are shown as cash outflow, but are not subtracted from profit
 * because their cost reaches the report through COGS (and spoilage) instead.
 */
export function calculateReport(
  orders: Order[],
  inputs: ReportInputs,
  from: string,
  to: string,
): ReportOverview {
  const delivered = orders.filter(
    (order) => order.status === 'delivered' && isWithinRange(order.createdAt, from, to),
  )

  const productSalesPaise = sumPaise(delivered.map((order) => toPaise(order.subtotal)))
  const deliveryFeesPaise = sumPaise(delivered.map((order) => toPaise(order.deliveryFee)))
  const cogsPaise = sumPaise(
    delivered.flatMap((order) =>
      order.items.map((item) => lineTotalPaise(item.unitCost ?? 0, item.quantity)),
    ),
  )
  const expensesPaise = toPaise(inputs.expenses)
  const spoilagePaise = toPaise(inputs.spoilageCost)

  const grossProfitPaise = productSalesPaise - cogsPaise
  const netProfitPaise =
    grossProfitPaise + deliveryFeesPaise - expensesPaise - spoilagePaise

  const unitsSold = delivered.reduce(
    (sum, order) => sum + order.items.reduce((qty, item) => qty + item.quantity, 0),
    0,
  )
  const ordersMissingCost = delivered.filter((order) =>
    order.items.some((item) => !item.unitCost || item.unitCost <= 0),
  ).length

  return {
    productSales: fromPaise(productSalesPaise),
    deliveryFees: fromPaise(deliveryFeesPaise),
    grossSales: fromPaise(productSalesPaise + deliveryFeesPaise),
    cogs: fromPaise(cogsPaise),
    grossProfit: fromPaise(grossProfitPaise),
    mandiPurchases: inputs.mandiPurchases,
    expenses: inputs.expenses,
    spoilageCost: inputs.spoilageCost,
    netProfit: fromPaise(netProfitPaise),
    ordersDelivered: delivered.length,
    unitsSold: Math.round(unitsSold * 1000) / 1000,
    averageOrderValue: delivered.length
      ? fromPaise(Math.round(productSalesPaise / delivered.length))
      : 0,
    costsIncomplete: ordersMissingCost > 0,
    ordersMissingCost,
  }
}

/** Cost of spoilage recorded in the period, valued at the cost at write-off time. */
export function calculateSpoilageCost(
  movements: StockMovement[],
  from: string,
  to: string,
): number {
  return fromPaise(
    sumPaise(
      movements
        .filter(
          (movement) =>
            movement.type === 'spoilage' && isWithinRange(movement.createdAt, from, to),
        )
        .map((movement) => lineTotalPaise(movement.unitCost, Math.abs(movement.quantity))),
    ),
  )
}

export function lowStockProducts(products: Product[]): Product[] {
  return products.filter(
    (product) =>
      !product.isArchived &&
      product.isAvailable &&
      product.stockQty <= product.lowStockThreshold,
  )
}

export function availableStockForCart(product: Product, inCart: number): number {
  return Math.max(0, product.stockQty - inCart)
}
