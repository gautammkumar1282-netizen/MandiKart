import { describe, expect, it } from 'vitest'
import { pickAutoRider, rankAvailableRiders } from './assignment'
import type { DeliveryEmployee, Order } from '../types'

function rider(overrides: Partial<DeliveryEmployee>): DeliveryEmployee {
  return {
    id: 'rider_1',
    name: 'Ravi',
    phone: '9876543210',
    email: 'ravi@example.test',
    vehicle: 'Activa',
    isActive: true,
    isOnDuty: true,
    payModel: 'per_delivery',
    payRate: 30,
    joinedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function order(overrides: Partial<Order>): Order {
  return {
    id: 'order_1',
    status: 'assigned',
    assignedTo: null,
    ...overrides,
  } as Order
}

describe('auto rider assignment', () => {
  it('picks the on-duty rider with the fewest active jobs', () => {
    const riders = [
      rider({ id: 'busy', name: 'Busy' }),
      rider({ id: 'free', name: 'Free' }),
    ]
    const orders = [
      order({ id: 'a', assignedTo: 'busy' }),
      order({ id: 'b', assignedTo: 'busy' }),
      order({ id: 'c', assignedTo: 'free', status: 'delivered' }),
    ]

    expect(pickAutoRider(riders, orders)?.id).toBe('free')
  })

  it('ignores inactive and off-duty riders', () => {
    const riders = [
      rider({ id: 'off', name: 'Off', isOnDuty: false }),
      rider({ id: 'inactive', name: 'Inactive', isActive: false }),
      rider({ id: 'available', name: 'Available' }),
    ]

    expect(rankAvailableRiders(riders, []).map((entry) => entry.id)).toEqual(['available'])
  })

  it('skips the current rider when changing an assignment', () => {
    const riders = [rider({ id: 'current' }), rider({ id: 'other', name: 'Other' })]

    expect(pickAutoRider(riders, [], { excludeEmployeeId: 'current' })?.id).toBe('other')
  })

  it('does not count the order being assigned against its rider', () => {
    const riders = [rider({ id: 'first' }), rider({ id: 'second', name: 'Aarav' })]
    const orders = [
      order({ id: 'target', assignedTo: 'first', status: 'assigned' }),
      order({ id: 'other', assignedTo: 'second', status: 'assigned' }),
    ]

    expect(pickAutoRider(riders, orders, { ignoreOrderId: 'target' })?.id).toBe('first')
  })
})
