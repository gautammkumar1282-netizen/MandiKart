import { describe, expect, it } from 'vitest'
import {
  amountUntilFreeDelivery,
  calculateDeliveryFee,
  calculateEmployeeEarnings,
  calculateReport,
  canTransition,
  isServiceable,
  orderTotal,
} from './business'
import type { DeliveryEmployee, Order, StoreSettings } from '../types'

const settings = {
  freeDeliveryThreshold: 200,
  deliveryFee: 30,
  serviceablePincodes: ['411038', '411052'],
} as StoreSettings

function order(overrides: Partial<Order>): Order {
  return {
    id: 'order_test',
    status: 'delivered',
    assignedTo: 'emp_test',
    subtotal: 150,
    deliveryFee: 30,
    total: 180,
    items: [
      {
        productId: 'prod_test',
        name: 'Tomato',
        quantity: 1,
        unitLabel: 'kg',
        price: 42,
        lineTotal: 42,
        unitCost: 30,
      },
    ],
    createdAt: '2026-10-10T10:00:00.000Z',
    ...overrides,
  } as Order
}

function rider(overrides: Partial<DeliveryEmployee>): DeliveryEmployee {
  return {
    id: 'emp_test',
    payModel: 'per_delivery',
    payRate: 40,
    ...overrides,
  } as DeliveryEmployee
}

describe('delivery rules', () => {
  it('adds the delivery fee below the threshold', () => {
    expect(calculateDeliveryFee(199, settings)).toBe(30)
    expect(orderTotal(199, settings)).toBe(229)
  })

  it('makes delivery free at the threshold', () => {
    expect(calculateDeliveryFee(200, settings)).toBe(0)
    expect(amountUntilFreeDelivery(200, settings)).toBe(0)
    expect(amountUntilFreeDelivery(80, settings)).toBe(120)
  })

  it('checks serviceable pincodes without surrounding whitespace', () => {
    expect(isServiceable(' 411038 ', settings)).toBe(true)
    expect(isServiceable('400001', settings)).toBe(false)
  })
})

describe('order lifecycle', () => {
  it('allows only the next valid status', () => {
    expect(canTransition('placed', 'confirmed')).toBe(true)
    expect(canTransition('confirmed', 'packed')).toBe(true)
    expect(canTransition('placed', 'delivered')).toBe(false)
    expect(canTransition('delivered', 'cancelled')).toBe(false)
  })
})

describe('earnings and reports', () => {
  const delivered = [
    order({ id: 'a', subtotal: 150, createdAt: '2026-10-10T10:00:00.000Z' }),
    order({ id: 'b', subtotal: 250, createdAt: '2026-10-12T10:00:00.000Z' }),
    order({ id: 'c', subtotal: 500, status: 'cancelled', createdAt: '2026-10-13T10:00:00.000Z' }),
  ]

  it('calculates per-delivery pay from completed orders only', () => {
    const result = calculateEmployeeEarnings(rider({}), delivered, '2026-10-01', '2026-10-31')
    expect(result.deliveredCount).toBe(2)
    expect(result.amount).toBe(80)
  })

  it('calculates commission from delivered product value', () => {
    const result = calculateEmployeeEarnings(
      rider({ payModel: 'commission', payRate: 10 }),
      delivered,
      '2026-10-01',
      '2026-10-31',
    )
    expect(result.amount).toBe(40)
  })

  it('reports revenue, costs, and profit from delivered orders', () => {
    const report = calculateReport(
      delivered,
      { mandiPurchases: 100, expenses: 50, spoilageCost: 0 },
      '2026-10-01',
      '2026-10-31',
    )
    expect(report.ordersDelivered).toBe(2)
    expect(report.productSales).toBe(400)
    expect(report.deliveryFees).toBe(60)
    expect(report.grossSales).toBe(460)
    expect(report.cogs).toBe(60)
    expect(report.grossProfit).toBe(340)
    expect(report.netProfit).toBe(350)
    expect(report.mandiPurchases).toBe(100)
  })
})
