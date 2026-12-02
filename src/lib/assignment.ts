import type { DeliveryEmployee, Order } from '../types'

export const activeDeliveryStatuses: Order['status'][] = [
  'assigned',
  'picked_up',
  'out_for_delivery',
]

export function activeJobsFor(employeeId: string, orders: Order[], ignoreOrderId?: string): number {
  return orders.filter(
    (order) =>
      order.assignedTo === employeeId &&
      order.id !== ignoreOrderId &&
      activeDeliveryStatuses.includes(order.status),
  ).length
}

/**
 * Riders who can receive a new order, least busy first.
 * Ties are broken alphabetically so auto-assignment is predictable.
 */
export function rankAvailableRiders(
  employees: DeliveryEmployee[],
  orders: Order[],
  options: { ignoreOrderId?: string; excludeEmployeeId?: string } = {},
): DeliveryEmployee[] {
  return employees
    .filter(
      (employee) =>
        employee.isActive &&
        employee.isOnDuty &&
        employee.id !== options.excludeEmployeeId,
    )
    .sort((a, b) => {
      const load = activeJobsFor(a.id, orders, options.ignoreOrderId) -
        activeJobsFor(b.id, orders, options.ignoreOrderId)
      if (load !== 0) return load
      return a.name.localeCompare(b.name)
    })
}

export function pickAutoRider(
  employees: DeliveryEmployee[],
  orders: Order[],
  options: { ignoreOrderId?: string; excludeEmployeeId?: string } = {},
): DeliveryEmployee | null {
  return rankAvailableRiders(employees, orders, options)[0] ?? null
}
