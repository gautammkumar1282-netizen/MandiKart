import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, History, PackageCheck, Wallet } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Badge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { calculateEmployeeEarnings, paymentMethodLabel } from '../../lib/business'
import { dateInputValue, formatCurrency, formatDate, formatDateTime, pluralize, relativeDay, startOfDay } from '../../lib/utils'

export function DeliveryHistoryPage() {
  usePageTitle('Delivery history')
  const { session } = useAuth()
  const { orders, employees } = useData()
  const [filter, setFilter] = useState<'all' | 'month'>('all')
  const rider = employees.find((employee) => employee.id === session?.userId)

  const monthStart = new Date()
  monthStart.setDate(1)
  const monthFrom = dateInputValue(monthStart)
  const monthTo = dateInputValue(new Date())
  const monthEarnings = rider ? calculateEmployeeEarnings(rider, orders, monthFrom, monthTo) : { amount: 0, deliveredCount: 0 }

  const delivered = orders
    .filter((order) => order.assignedTo === session?.userId && order.status === 'delivered')
    .filter((order) => {
      if (filter === 'month') {
        return startOfDay(order.createdAt).getTime() >= startOfDay(monthStart).getTime()
      }
      return true
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())

  const totalValue = delivered.reduce((sum, order) => sum + order.total, 0)

  return (
    <div>
      <PageHeader
        eyebrow="Your work"
        title="Delivery history"
        description="Completed deliveries assigned to you, newest first. History is based on your Supabase records."
        actions={<Badge tone="slate">{orders.filter((order) => order.assignedTo === session?.userId && order.status === 'delivered').length} all time</Badge>}
      />

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Card className="p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">This month</p>
          <p className="num mt-1 text-xl font-extrabold text-ink">{monthEarnings.deliveredCount}</p>
          <p className="text-[10px] text-muted">deliveries</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Month earnings</p>
          <p className="num mt-1 text-xl font-extrabold text-brand-800">{formatCurrency(monthEarnings.amount)}</p>
          <p className="text-[10px] text-muted">calculated</p>
        </Card>
        <Card className="col-span-2 p-3.5 sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Delivered value</p>
          <p className="num mt-1 text-xl font-extrabold text-ink">{formatCurrency(totalValue)}</p>
          <p className="text-[10px] text-muted">{pluralize(delivered.length, 'shown order')}</p>
        </Card>
      </div>

      <div className="mb-4 flex gap-1 rounded-xl bg-cream p-1 sm:max-w-xs">
        <button type="button" onClick={() => setFilter('all')} className={`min-h-9 flex-1 rounded-lg text-[11px] font-semibold ${filter === 'all' ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}>All time</button>
        <button type="button" onClick={() => setFilter('month')} className={`min-h-9 flex-1 rounded-lg text-[11px] font-semibold ${filter === 'month' ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}>This month</button>
      </div>

      {delivered.length ? (
        <Card className="overflow-hidden">
          <div className="divide-y divide-line">
            {delivered.map((order) => (
              <Link key={order.id} to={`/delivery/orders/${order.id}`} className="flex items-start gap-3 p-3.5 transition hover:bg-cream/40">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-ink">{order.orderNumber}</p>
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">{order.customerName} · {order.address.pincode}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-muted">
                    <span>{relativeDay(order.updatedAt)} · {formatDateTime(order.updatedAt)}</span>
                    <span>{pluralize(order.items.length, 'item')}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="num text-sm font-bold text-ink">{formatCurrency(order.total)}</p>
                  <p className="mt-0.5 text-[9px] text-muted">{paymentMethodLabel(order.paymentMethod, true)}</p>
                  <ArrowRight className="ml-auto mt-1 h-3.5 w-3.5 text-muted" />
                </div>
              </Link>
            ))}
          </div>
          <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
            {pluralize(delivered.length, 'completed delivery', 'completed deliveries')} · {formatDate(delivered[delivered.length - 1].updatedAt)} to {formatDate(delivered[0].updatedAt)}
          </div>
        </Card>
      ) : (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title={filter === 'month' ? 'No deliveries this month' : 'No completed deliveries yet'}
          description="Completed jobs appear here after the customer OTP is verified."
          action={<Link to="/delivery/orders" className="text-xs font-bold text-brand-700 underline underline-offset-2">Back to assigned orders</Link>}
        />
      )}

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
        <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Order totals are shown for context. Your actual pay follows the pay model configured by the
        store and is calculated in Earnings.
        <PackageCheck className="ml-auto h-3.5 w-3.5 shrink-0" />
      </div>
    </div>
  )
}
