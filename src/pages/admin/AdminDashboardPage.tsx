import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  Bike,
  Boxes,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  PackageCheck,
  Plus,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { getActiveOrders, getTodaysOrders, lowStockProducts, paymentMethodLabel } from '../../lib/business'
import {
  formatCurrency,
  formatDateTime,
  formatShortDate,
  formatTime,
  startOfDay,
  pluralize,
} from '../../lib/utils'

export function AdminDashboardPage() {
  usePageTitle('Owner dashboard')
  const { orders, products, employees, settings, mandiPurchases, expenses } = useData()

  const today = getTodaysOrders(orders)
  const active = getActiveOrders(orders)
  const placed = orders.filter((order) => order.status === 'placed')
  const packedUnassigned = orders.filter((order) => order.status === 'packed')
  const lowStock = lowStockProducts(products)
  const pendingPayments = orders.filter(
    (order) => order.paymentStatus === 'pending' && order.status !== 'cancelled',
  )
  const pendingTotal = pendingPayments.reduce((sum, order) => sum + order.total, 0)
  const deliveredToday = today.filter((order) => order.status === 'delivered')
  const deliveredValue = deliveredToday.reduce((sum, order) => sum + order.total, 0)
  const pendingOnline = orders.filter(
    (order) =>
      (order.paymentMethod === 'upi' || order.paymentMethod === 'razorpay') &&
      order.paymentStatus === 'pending',
  )
  const onDuty = employees.filter((employee) => employee.isActive && employee.isOnDuty)
  const recent = [...orders]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6)

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    const dayStart = startOfDay(date).getTime()
    const count = orders.filter((order) => startOfDay(order.createdAt).getTime() === dayStart).length
    return { date, count }
  })
  const maxCount = Math.max(1, ...days.map((day) => day.count))
  const monthPurchases = mandiPurchases
    .filter((purchase) => purchase.date.slice(0, 7) === new Date().toISOString().slice(0, 7))
    .reduce((sum, purchase) => sum + purchase.totalCost, 0)
  const monthExpenses = expenses
    .filter((expense) => expense.date.slice(0, 7) === new Date().toISOString().slice(0, 7))
    .reduce((sum, expense) => sum + expense.amount, 0)

  const attention = [
    placed.length
      ? {
          icon: ClipboardList,
          title: `${pluralize(placed.length, 'new order')} waiting for confirmation`,
          detail: 'Confirm each order before packing.',
          to: '/admin/orders?status=placed',
          tone: 'amber' as const,
        }
      : null,
    packedUnassigned.length
      ? {
          icon: Bike,
          title: `${pluralize(packedUnassigned.length, 'packed order')} needs a rider`,
          detail: 'Assign an on-duty delivery partner.',
          to: '/admin/delivery',
          tone: 'blue' as const,
        }
      : null,
    lowStock.length
      ? {
          icon: Boxes,
          title: `${pluralize(lowStock.length, 'product')} low on stock`,
          detail: 'Review stock before the next rush.',
          to: '/admin/inventory?filter=low',
          tone: 'red' as const,
        }
      : null,
    pendingOnline.length
      ? {
          icon: IndianRupee,
          title: `${pluralize(pendingOnline.length, 'online payment')} to check`,
          detail: 'Legacy UPI orders can still be reconciled; Razorpay captures arrive automatically.',
          to: '/admin/payments?filter=pending',
          tone: 'slate' as const,
        }
      : null,
  ].filter(Boolean)

  return (
    <div>
      <PageHeader
        eyebrow={`${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        title="Good morning, store team."
        description={
          settings.isAcceptingOrders
            ? 'The store is open for new orders. Here is what needs attention today.'
            : 'New orders are paused. The existing orders below still need to be completed.'
        }
        actions={
          <>
            <Link to="/admin/products/new">
              <Button size="sm"><Plus className="h-4 w-4" /> Add product</Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's orders"
          value={today.length}
          hint={`${active.length} open · ${deliveredToday.length} delivered`}
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <StatCard
          label="Delivered value today"
          value={formatCurrency(deliveredValue)}
          hint={`${pluralize(deliveredToday.length, 'completed delivery', 'completed deliveries')}`}
          icon={<PackageCheck className="h-4 w-4" />}
          tone="blue"
        />
        <StatCard
          label="Pending payments"
          value={formatCurrency(pendingTotal)}
          hint={`${pluralize(pendingPayments.length, 'order')} awaiting payment`}
          icon={<IndianRupee className="h-4 w-4" />}
          tone="amber"
        />
        <StatCard
          label="Low stock"
          value={lowStock.length}
          hint={lowStock.length ? 'At or below the reorder level' : 'Everything is above threshold'}
          icon={<Boxes className="h-4 w-4" />}
          tone={lowStock.length ? 'red' : 'slate'}
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">Order volume</h2>
              <p className="mt-1 text-[11px] text-muted">Last 7 days, based on orders placed.</p>
            </div>
            <Badge tone="slate">{orders.length} total records</Badge>
          </div>
          <div className="mt-6 flex h-40 items-end gap-2 sm:gap-3">
            {days.map((day) => (
              <div key={day.date.toISOString()} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <span className="num text-[10px] font-bold text-muted">{day.count || ''}</span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-lg bg-brand-600/85 transition-all hover:bg-brand-700"
                    style={{ height: `${Math.max(day.count ? 10 : 3, (day.count / maxCount) * 100)}%` }}
                    title={`${formatShortDate(day.date.toISOString())}: ${pluralize(day.count, 'order')}`}
                  />
                </div>
                <span className="text-[10px] font-semibold text-muted">{formatShortDate(day.date.toISOString())}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mandi this month</p>
              <p className="num mt-1 text-sm font-bold text-ink">{formatCurrency(monthPurchases)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Expenses this month</p>
              <p className="num mt-1 text-sm font-bold text-ink">{formatCurrency(monthExpenses)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Riders on duty</p>
              <p className="num mt-1 text-sm font-bold text-ink">{onDuty.length} of {employees.filter((e) => e.isActive).length}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">Needs attention</h2>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          {attention.length ? (
            <div className="mt-3 space-y-2">
              {attention.map((item) => {
                if (!item) return null
                const Icon = item.icon
                return (
                  <Link
                    key={item.title}
                    to={item.to}
                    className="group flex items-start gap-3 rounded-xl border border-line p-3 transition hover:border-brand-300 hover:bg-brand-50/40"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream text-brand-700">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-ink">{item.title}</span>
                      <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">{item.detail}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted transition group-hover:text-brand-700" />
                  </Link>
                )
              })}
            </div>
          ) : (
            <div className="mt-3 flex flex-col items-center justify-center rounded-xl bg-brand-50 py-8 text-center">
              <CheckCircle2 className="h-7 w-7 text-brand-700" />
              <p className="mt-2 text-xs font-bold text-brand-950">Nothing urgent</p>
              <p className="mt-0.5 text-[10px] text-brand-900/60">Orders, stock and payments look settled.</p>
            </div>
          )}

          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink">On duty now</h3>
              <Link to="/admin/delivery" className="text-[10px] font-bold text-brand-700 hover:underline">Delivery board</Link>
            </div>
            <div className="mt-2 space-y-2">
              {onDuty.length ? onDuty.map((rider) => {
                const riderOrders = active.filter((order) => order.assignedTo === rider.id)
                return (
                  <div key={rider.id} className="flex items-center gap-2.5 rounded-lg border border-line px-2.5 py-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">
                      {rider.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-ink">{rider.name}</p>
                      <p className="text-[9px] text-muted">{rider.vehicle}</p>
                    </div>
                    <Badge tone={riderOrders.length ? 'amber' : 'green'}>
                      {riderOrders.length ? pluralize(riderOrders.length, 'job') : 'Free'}
                    </Badge>
                  </div>
                )
              }) : (
                <p className="rounded-lg bg-cream p-3 text-[11px] text-muted">No riders are on duty.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-bold text-ink">Recent orders</h2>
              <p className="mt-0.5 text-[11px] text-muted">Newest records in your store.</p>
            </div>
            <Link to="/admin/orders" className="text-[11px] font-bold text-brand-700 hover:underline">View all</Link>
          </div>
          {recent.length ? (
            <div className="divide-y divide-line">
              {recent.map((order) => (
                <Link
                  key={order.id}
                  to={`/admin/orders/${order.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-cream/50 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-ink">{order.orderNumber}</p>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 truncate text-[11px] text-muted">
                      {order.customerName} · {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num text-xs font-bold text-ink">{formatCurrency(order.total)}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{formatTime(order.createdAt)}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState title="No orders yet" description="New orders will appear here." />
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Quick actions</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link to="/admin/orders?status=placed" className="rounded-xl border border-line p-3 transition hover:border-brand-300 hover:bg-brand-50/40">
                <ClipboardList className="h-4 w-4 text-brand-700" />
                <p className="mt-2 text-[11px] font-bold text-ink">New orders</p>
                <p className="mt-0.5 text-[10px] text-muted">{placed.length} waiting</p>
              </Link>
              <Link to="/admin/mandi" className="rounded-xl border border-line p-3 transition hover:border-brand-300 hover:bg-brand-50/40">
                <ShoppingCart className="h-4 w-4 text-brand-700" />
                <p className="mt-2 text-[11px] font-bold text-ink">Record mandi</p>
                <p className="mt-0.5 text-[10px] text-muted">Add a purchase</p>
              </Link>
              <Link to="/admin/inventory" className="rounded-xl border border-line p-3 transition hover:border-brand-300 hover:bg-brand-50/40">
                <Boxes className="h-4 w-4 text-brand-700" />
                <p className="mt-2 text-[11px] font-bold text-ink">Adjust stock</p>
                <p className="mt-0.5 text-[10px] text-muted">{lowStock.length} low items</p>
              </Link>
              <Link to="/admin/reports" className="rounded-xl border border-line p-3 transition hover:border-brand-300 hover:bg-brand-50/40">
                <Wallet className="h-4 w-4 text-brand-700" />
                <p className="mt-2 text-[11px] font-bold text-ink">Reports</p>
                <p className="mt-0.5 text-[10px] text-muted">Profit & sales</p>
              </Link>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Pending payments</h2>
              <Link to="/admin/payments" className="text-[10px] font-bold text-brand-700 hover:underline">Open ledger</Link>
            </div>
            {pendingPayments.length ? (
              <div className="mt-3 space-y-2">
                {pendingPayments.slice(0, 3).map((order) => (
                  <Link key={order.id} to={`/admin/orders/${order.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2.5 hover:bg-cream/50">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-ink">{order.orderNumber}</p>
                      <p className="text-[9px] text-muted">{order.customerName} · {paymentMethodLabel(order.paymentMethod, true)}</p>
                    </div>
                    <div className="text-right">
                      <p className="num text-[11px] font-bold text-ink">{formatCurrency(order.total)}</p>
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-lg bg-brand-50 p-3 text-[11px] text-brand-900">No pending payments.</p>
            )}
          </Card>

          <div className="flex items-center gap-2 rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
            <Truck className="h-4 w-4 shrink-0 text-brand-700" />
            Delivery status is updated manually by the store and rider. No background simulation runs.
          </div>
        </div>
      </div>
    </div>
  )
}
