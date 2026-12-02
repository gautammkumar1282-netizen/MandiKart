import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  CheckCheck,
  ClipboardList,
  PackageCheck,
  Search,
  Truck,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge, OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Input'
import { StatCard } from '../../components/ui/StatCard'
import { formatCurrency, formatDateTime, startOfDay } from '../../lib/utils'
import { paymentMethodLabel } from '../../lib/business'
import type { Order, OrderStatus } from '../../types'

type OrderTab = 'all' | 'new' | 'progress' | 'delivered' | 'cancelled'

const progressStatuses: OrderStatus[] = ['confirmed', 'packed', 'assigned', 'picked_up', 'out_for_delivery']

function tabForStatus(status: string | null): OrderTab {
  if (!status) return 'all'
  if (status === 'placed') return 'new'
  if (status === 'delivered') return 'delivered'
  if (status === 'cancelled') return 'cancelled'
  if (progressStatuses.includes(status as OrderStatus)) return 'progress'
  return 'all'
}

export function AdminOrdersPage() {
  usePageTitle('Orders')
  const { orders, employees, updateOrderStatus, autoAssignOrder, assignOrder } = useData()
  const { toast, confirm } = useFeedback()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<OrderTab>(() => tabForStatus(searchParams.get('status')))
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week'>('all')

  const sorted = useMemo(
    () => [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders],
  )

  const today = startOfDay(new Date()).getTime()
  const weekAgo = today - 6 * 86_400_000

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return sorted.filter((order) => {
      if (tab === 'new' && order.status !== 'placed') return false
      if (tab === 'progress' && !progressStatuses.includes(order.status)) return false
      if (tab === 'delivered' && order.status !== 'delivered') return false
      if (tab === 'cancelled' && order.status !== 'cancelled') return false
      if (dateFilter === 'today' && startOfDay(order.createdAt).getTime() !== today) return false
      if (dateFilter === 'week' && new Date(order.createdAt).getTime() < weekAgo) return false
      if (
        needle &&
        !order.orderNumber.toLowerCase().includes(needle) &&
        !order.customerName.toLowerCase().includes(needle) &&
        !order.customerPhone.includes(needle) &&
        !order.address.pincode.includes(needle)
      ) {
        return false
      }
      return true
    })
  }, [sorted, tab, query, dateFilter, today, weekAgo])

  const newCount = orders.filter((order) => order.status === 'placed').length
  const progressCount = orders.filter((order) => progressStatuses.includes(order.status)).length
  const deliveredCount = orders.filter((order) => order.status === 'delivered').length
  const openValue = orders
    .filter((order) => ['placed', 'confirmed', 'packed', 'assigned', 'picked_up', 'out_for_delivery'].includes(order.status))
    .reduce((sum, order) => sum + order.total, 0)

  const tabs: Array<{ value: OrderTab; label: string; count: number }> = [
    { value: 'all', label: 'All orders', count: orders.length },
    { value: 'new', label: 'New', count: newCount },
    { value: 'progress', label: 'In progress', count: progressCount },
    { value: 'delivered', label: 'Delivered', count: deliveredCount },
    { value: 'cancelled', label: 'Cancelled', count: orders.filter((order) => order.status === 'cancelled').length },
  ]

  async function advance(order: Order) {
    const next: OrderStatus | null =
      order.status === 'placed' ? 'confirmed' : order.status === 'confirmed' ? 'packed' : null
    if (!next) return
    const ok = await confirm({
      title: next === 'confirmed' ? `Confirm ${order.orderNumber}?` : `Mark ${order.orderNumber} as packed?`,
      description:
        next === 'confirmed'
          ? 'Confirm that the store has received and accepted this order. Stock is already reserved.'
          : 'Mark the order as weighed and packed, ready for rider assignment.',
      confirmLabel: next === 'confirmed' ? 'Confirm order' : 'Mark packed',
    })
    if (!ok) return
    try {
      await updateOrderStatus(order.id, next)
      if (next === 'packed') {
        const preassigned = employees.find((employee) => employee.id === order.assignedTo)
        try {
          if (preassigned) {
            await assignOrder(order.id, preassigned.id)
            toast.success(`Order packed and assigned to pre-assigned rider ${preassigned.name}.`)
          } else {
            const rider = await autoAssignOrder(order.id)
            toast.success(`Order packed and auto-assigned to ${rider.name}.`)
          }
        } catch (error) {
          toast.info(
            `Order packed. ${
              error instanceof Error
                ? error.message
                : 'Assign a rider from the delivery board.'
            }`,
          )
        }
      } else {
        toast.success('Order confirmed.')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be updated.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Orders"
        description="Confirm, pack and hand off orders. Delivery status changes come from the rider's workspace."
        actions={<Badge tone={newCount ? 'amber' : 'slate'}>{newCount} new</Badge>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open orders" value={newCount + progressCount} hint="Not yet delivered or cancelled" icon={<ClipboardList className="h-4 w-4" />} tone={newCount ? 'amber' : 'slate'} />
        <StatCard label="Awaiting confirmation" value={newCount} hint="New orders that need review" icon={<CheckCheck className="h-4 w-4" />} tone="blue" />
        <StatCard label="Open order value" value={formatCurrency(openValue)} hint="Total including delivery fees" icon={<Truck className="h-4 w-4" />} />
        <StatCard label="Delivered" value={deliveredCount} hint="All time" icon={<PackageCheck className="h-4 w-4" />} tone="green" />
      </div>

      <div className="rounded-2xl border border-line bg-white shadow-soft">
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search order number, customer, phone or pincode"
              label="Search orders"
              className="flex-1"
            />
            <Select
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value as 'all' | 'today' | 'week')}
              className="sm:w-40"
            >
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="week">Last 7 days</option>
            </Select>
          </div>
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-cream p-1">
            {tabs.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  tab === item.value ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
                <span className={`num rounded-full px-1.5 py-0.5 text-[10px] ${tab === item.value ? 'bg-brand-50 text-brand-800' : 'bg-white text-muted'}`}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {filtered.length ? (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-cream/50 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Order</th>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Payment</th>
                    <th className="px-4 py-2.5 font-semibold">Total</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((order) => (
                    <tr key={order.id} className="hover:bg-cream/30">
                      <td className="px-4 py-3">
                        <Link to={`/admin/orders/${order.id}`} className="font-bold text-ink hover:text-brand-700 hover:underline">
                          {order.orderNumber}
                        </Link>
                        <p className="mt-0.5 text-[10px] text-muted">{formatDateTime(order.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{order.customerName}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{order.customerPhone} · {order.address.pincode}</p>
                      </td>
                      <td className="px-4 py-3"><OrderStatusBadge status={order.status} /></td>
                      <td className="px-4 py-3">
                        <p className="text-[10px] font-semibold text-muted">{paymentMethodLabel(order.paymentMethod)}</p>
                        <div className="mt-1"><PaymentStatusBadge status={order.paymentStatus} /></div>
                      </td>
                      <td className="num px-4 py-3 font-bold text-ink">{formatCurrency(order.total)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {order.status === 'placed' || order.status === 'confirmed' ? (
                            <Button size="sm" variant="secondary" onClick={() => void advance(order)}>
                              {order.status === 'placed' ? 'Confirm' : 'Pack'}
                            </Button>
                          ) : null}
                          <Link to={`/admin/orders/${order.id}`}>
                            <Button size="sm" variant="ghost">
                              Manage <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line lg:hidden">
              {filtered.map((order) => (
                <div key={order.id} className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link to={`/admin/orders/${order.id}`} className="text-xs font-bold text-ink">{order.orderNumber}</Link>
                      <p className="mt-0.5 text-[10px] text-muted">{formatDateTime(order.createdAt)}</p>
                    </div>
                    <p className="num text-sm font-extrabold text-ink">{formatCurrency(order.total)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={order.status} />
                    <PaymentStatusBadge status={order.paymentStatus} />
                    <Badge tone="slate">{paymentMethodLabel(order.paymentMethod, true)}</Badge>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">{order.customerName} · {order.customerPhone}</p>
                  <p className="text-[10px] text-muted">{order.address.line1}, {order.address.pincode}</p>
                  <div className="mt-3 flex gap-2">
                    {order.status === 'placed' || order.status === 'confirmed' ? (
                      <Button size="sm" variant="secondary" className="flex-1" onClick={() => void advance(order)}>
                        {order.status === 'placed' ? 'Confirm order' : 'Mark packed'}
                      </Button>
                    ) : null}
                    <Link to={`/admin/orders/${order.id}`} className="flex-1">
                      <Button size="sm" className="w-full">Manage order</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No orders match"
              description="Try another status, date range or search term."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setTab('all'); setDateFilter('all') }}>Clear filters</Button>}
            />
          </div>
        )}
        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Showing {filtered.length} of {orders.length} orders. Open an order to assign a rider, update payment or cancel.
        </div>
      </div>
    </div>
  )
}
