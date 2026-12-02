import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Banknote,
  Bike,
  CheckCircle2,
  ClipboardList,
  Clock3,
  CreditCard,
  MapPin,
  Phone,
  Smartphone,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Badge, OrderStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { DeliveryOrderActions } from '../../components/delivery/DeliveryOrderActions'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime, formatQuantity, pluralize } from '../../lib/utils'
import type { OrderStatus } from '../../types'

type JobTab = 'all' | 'pickup' | 'transit' | 'arriving'

const jobStatuses: OrderStatus[] = ['assigned', 'picked_up', 'out_for_delivery']

export function DeliveryOrdersPage() {
  usePageTitle('Assigned orders')
  const { session } = useAuth()
  const { orders, employees, settings } = useData()
  const [tab, setTab] = useState<JobTab>('all')

  const rider = employees.find((employee) => employee.id === session?.userId)
  const jobs = orders
    .filter((order) => order.assignedTo === session?.userId && jobStatuses.includes(order.status))
    .sort((a, b) => {
      const order: Record<string, number> = { assigned: 0, picked_up: 1, out_for_delivery: 2 }
      return (order[a.status] ?? 3) - (order[b.status] ?? 3) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

  const shown = jobs.filter((order) => {
    if (tab === 'pickup') return order.status === 'assigned'
    if (tab === 'transit') return order.status === 'picked_up'
    if (tab === 'arriving') return order.status === 'out_for_delivery'
    return true
  })

  const assignedCount = jobs.filter((order) => order.status === 'assigned').length
  const transitCount = jobs.filter((order) => order.status === 'picked_up').length
  const arrivingCount = jobs.filter((order) => order.status === 'out_for_delivery').length

  return (
    <div>
      <PageHeader
        eyebrow="Today's route"
        title="Assigned orders"
        description="Confirm pickup at the store, start delivery when you leave, then complete with the customer's OTP."
        actions={<Badge tone={rider?.isOnDuty ? 'green' : 'amber'}>{rider?.isOnDuty ? 'On duty' : 'Off duty'}</Badge>}
      />

      {!rider?.isOnDuty ? (
        <Notice tone="warning" title="You are off duty" className="mb-4">
          You can still finish existing jobs, but the store will not assign new orders until you switch
          on duty from the header.
        </Notice>
      ) : null}

      <div className="mb-5 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-line bg-white p-3 text-center shadow-soft">
          <p className="num text-xl font-extrabold text-amber-700">{assignedCount}</p>
          <p className="text-[10px] font-semibold text-muted">To pick up</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3 text-center shadow-soft">
          <p className="num text-xl font-extrabold text-sky-700">{transitCount}</p>
          <p className="text-[10px] font-semibold text-muted">Picked up</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3 text-center shadow-soft">
          <p className="num text-xl font-extrabold text-brand-800">{arrivingCount}</p>
          <p className="text-[10px] font-semibold text-muted">On the way</p>
        </div>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-cream p-1" role="tablist" aria-label="Assigned job status">
        {([
          ['all', 'All jobs', jobs.length],
          ['pickup', 'Pickup', assignedCount],
          ['transit', 'Picked up', transitCount],
          ['arriving', 'On the way', arrivingCount],
        ] as Array<[JobTab, string, number]>).map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold ${
              tab === value ? 'bg-white text-ink shadow-sm' : 'text-muted'
            }`}
          >
            {label}
            <span className={`num rounded-full px-1.5 py-0.5 text-[9px] ${tab === value ? 'bg-brand-50 text-brand-800' : 'bg-white text-muted'}`}>{count}</span>
          </button>
        ))}
      </div>

      {shown.length ? (
        <div className="space-y-3">
          {shown.map((order) => {
            const nextStep =
              order.status === 'assigned'
                ? 'Collect the packed bag from the store'
                : order.status === 'picked_up'
                  ? 'Start delivery when you leave'
                  : 'Complete handoff with the customer OTP'
            return (
              <Card key={order.id} className="overflow-hidden">
                <div className="border-b border-line px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/delivery/orders/${order.id}`} className="text-sm font-extrabold text-ink hover:text-brand-700">
                          {order.orderNumber}
                        </Link>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-muted">
                        <Clock3 className="h-3 w-3" /> Placed {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                    <Badge tone={order.paymentMethod === 'cod' ? 'amber' : order.paymentStatus === 'paid' ? 'green' : 'blue'}>
                      {order.paymentMethod === 'cod' ? (
                        <Banknote className="h-3 w-3" />
                      ) : order.paymentMethod === 'razorpay' ? (
                        <CreditCard className="h-3 w-3" />
                      ) : (
                        <Smartphone className="h-3 w-3" />
                      )}
                      {order.paymentMethod === 'cod'
                        ? 'Collect cash'
                        : order.paymentStatus === 'paid'
                          ? 'Paid online'
                          : paymentMethodLabel(order.paymentMethod, true)}
                    </Badge>
                  </div>
                </div>

                <div className="p-4">
                  <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                    <span>
                      <span className="font-bold">{order.customerName}</span><br />
                      {order.address.line1}
                      {order.address.line2 ? `, ${order.address.line2}` : ''}
                      {order.address.landmark ? `, ${order.address.landmark}` : ''}<br />
                      {order.address.city} — <span className="font-bold">{order.address.pincode}</span>
                    </span>
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={`tel:${order.customerPhone}`} className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[11px] font-bold text-ink hover:border-brand-300">
                      <Phone className="h-3.5 w-3.5 text-brand-700" /> Call customer
                    </a>
                    <Link to={`/delivery/orders/${order.id}/customer`} className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[11px] font-bold text-ink hover:border-brand-300">
                      <MapPin className="h-3.5 w-3.5 text-brand-700" /> Drop details
                    </Link>
                  </div>

                  <div className="mt-3 rounded-xl bg-cream/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Next step</p>
                      <p className="text-[10px] text-muted">{pluralize(order.items.length, 'item')}</p>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-ink">{nextStep}</p>
                    <p className="mt-1 text-[10px] text-muted">
                      {order.items.slice(0, 3).map((item) => `${item.name} ${formatQuantity(item.quantity, item.unitLabel)}`).join(' · ')}
                      {order.items.length > 3 ? ` · +${order.items.length - 3} more` : ''}
                    </p>
                  </div>

                  {order.customerNote ? (
                    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10px] leading-relaxed text-amber-950">
                      <span className="font-bold">Customer note: </span>{order.customerNote}
                    </div>
                  ) : null}

                  <div className="mt-3 rounded-xl border border-line p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] text-muted">Order total</p>
                      <p className="num text-base font-extrabold text-ink">{formatCurrency(order.total)}</p>
                    </div>
                    {order.paymentMethod === 'cod' ? (
                      <p className="mt-0.5 text-[10px] font-semibold text-amber-700">Collect {formatCurrency(order.total)} in cash</p>
                    ) : (
                      <p className="mt-0.5 text-[10px] text-muted">
                        {order.paymentStatus === 'paid' ? 'UPI already recorded as received' : 'UPI still needs store verification'}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1"><DeliveryOrderActions order={order} /></div>
                    <Link to={`/delivery/orders/${order.id}`}>
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted hover:text-brand-700" aria-label="Order details">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon={tab === 'all' ? <CheckCircle2 className="h-6 w-6" /> : <ClipboardList className="h-6 w-6" />}
          title={jobs.length ? 'No jobs in this filter' : 'No assigned jobs right now'}
          description={
            jobs.length
              ? 'Switch filters to see your other active deliveries.'
              : rider?.isOnDuty
                ? 'New packed orders will appear here when the store assigns them to you.'
                : 'You are off duty. Switch on duty from the header to receive assignments.'
          }
          action={
            jobs.length ? (
              <button type="button" onClick={() => setTab('all')} className="text-xs font-bold text-brand-700 underline underline-offset-2">Show all jobs</button>
            ) : undefined
          }
        />
      )}

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
        <Bike className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Delivery workspace. Share live GPS from the order screen when asked. Status changes only when
        you tap the actions above. Store contact: {settings.phone}.
      </div>
    </div>
  )
}
