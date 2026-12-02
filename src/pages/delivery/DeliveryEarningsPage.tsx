import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bike, CalendarDays, IndianRupee, Info, Wallet } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { PAY_MODEL_INFO, calculateEmployeeEarnings } from '../../lib/business'
import { dateInputValue, formatCurrency, formatDate, formatDateTime, pluralize, startOfDay } from '../../lib/utils'

function currentMonthValue(): string {
  return new Date().toISOString().slice(0, 7)
}

export function DeliveryEarningsPage() {
  usePageTitle('Earnings')
  const { session } = useAuth()
  const { orders, employees } = useData()
  const [month, setMonth] = useState(currentMonthValue())
  const rider = employees.find((employee) => employee.id === session?.userId)

  if (!rider) {
    return (
      <EmptyState
        title="Delivery account not found"
        description="This rider account is no longer active. Contact the store owner."
        action={<Link to="/delivery/profile" className="text-xs font-bold text-brand-700 underline underline-offset-2">Open profile</Link>}
      />
    )
  }

  const [year, monthNumber] = month.split('-').map(Number)
  const from = `${month}-01`
  const to = dateInputValue(new Date(year, monthNumber, 0))
  const result = calculateEmployeeEarnings(rider, orders, from, to)
  const deliveredJobs = orders
    .filter(
      (order) =>
        order.assignedTo === rider.id &&
        order.status === 'delivered' &&
        startOfDay(order.createdAt).getTime() >= startOfDay(from).getTime() &&
        startOfDay(order.createdAt).getTime() <= startOfDay(to).getTime(),
    )
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  const productValue = deliveredJobs.reduce((sum, order) => sum + order.subtotal, 0)
  const payInfo = PAY_MODEL_INFO[rider.payModel]
  const monthLabel = new Date(year, monthNumber - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

  return (
    <div>
      <PageHeader
        eyebrow="Pay"
        title="Earnings"
        description="Calculated from completed deliveries and the pay model configured by the store owner."
        actions={<Badge tone="slate">{payInfo.label}</Badge>}
      />

      <Card className="mb-4 p-4">
        <label htmlFor="earnings-month" className="text-[10px] font-bold uppercase tracking-wide text-muted">Earnings month</label>
        <input
          id="earnings-month"
          type="month"
          value={month}
          max={currentMonthValue()}
          onChange={(event) => setMonth(event.target.value || currentMonthValue())}
          className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 sm:max-w-xs"
        />
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-brand-900 p-4 text-white shadow-soft sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-lime-accent">Calculated earnings</p>
          <p className="num mt-2 text-3xl font-extrabold">{formatCurrency(result.amount)}</p>
          <p className="mt-1 text-[11px] text-white/60">{monthLabel}</p>
        </div>
        <Card className="p-4">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Delivered jobs</p>
          <p className="num mt-2 text-2xl font-extrabold text-ink">{result.deliveredCount}</p>
          <p className="mt-1 text-[10px] text-muted">OTP-verified completions</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Product value delivered</p>
          <p className="num mt-2 text-2xl font-extrabold text-ink">{formatCurrency(productValue)}</p>
          <p className="mt-1 text-[10px] text-muted">Before delivery fees</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-4 py-3.5">
            <h2 className="text-sm font-bold text-ink">Qualifying deliveries</h2>
            <p className="mt-0.5 text-[10px] text-muted">{result.formula}</p>
          </div>
          {deliveredJobs.length ? (
            <div className="divide-y divide-line">
              {deliveredJobs.map((order) => (
                <Link key={order.id} to={`/delivery/orders/${order.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream/40">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Bike className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-ink">{order.orderNumber}</p>
                    <p className="text-[10px] text-muted">{order.customerName} · {formatDateTime(order.updatedAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="num text-[11px] font-bold text-ink">{formatCurrency(order.subtotal)}</p>
                    <p className="text-[9px] text-muted">product value</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState
                icon={<Wallet className="h-6 w-6" />}
                title="No completed deliveries this month"
                description="Earnings appear after you complete a delivery with the customer OTP."
                action={<Link to="/delivery/orders" className="text-xs font-bold text-brand-700 underline underline-offset-2">View assigned orders</Link>}
              />
            </div>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
            {pluralize(deliveredJobs.length, 'delivery', 'deliveries')} qualify for {monthLabel}.
          </div>
        </Card>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><IndianRupee className="h-4 w-4 text-brand-700" /> Pay model</h2>
            <p className="mt-2 text-xs font-bold text-ink">{payInfo.label}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{payInfo.description}</p>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-cream p-3">
              <span className="text-[10px] font-semibold text-muted">Configured rate</span>
              <span className="num text-sm font-bold text-ink">
                {rider.payModel === 'commission' ? `${rider.payRate}%` : formatCurrency(rider.payRate)}
              </span>
            </div>
          </Card>

          <Notice tone="info" title="Calculated, not paid">
            These figures are estimates from your Supabase delivery records. The owner settles pay outside this app.
          </Notice>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><CalendarDays className="h-4 w-4 text-brand-700" /> Range used</h2>
            <p className="mt-2 text-[11px] text-muted">{formatDate(from)} to {formatDate(to)}</p>
            <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Fixed-salary riders show the configured monthly salary. Per-delivery and commission riders
              depend on completed jobs in this range.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
