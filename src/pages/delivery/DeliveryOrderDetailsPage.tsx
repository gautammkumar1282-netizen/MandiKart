import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Clock3,
  CreditCard,
  MapPin,
  MessageSquareText,
  Phone,
  Smartphone,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { OrderTimeline } from '../../components/customer/OrderTimeline'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { DeliveryOrderActions } from '../../components/delivery/DeliveryOrderActions'
import { LiveLocationShare } from '../../components/delivery/LiveLocationShare'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime, formatQuantity, pluralize } from '../../lib/utils'

export function DeliveryOrderDetailsPage() {
  const { orderId } = useParams()
  const { session } = useAuth()
  const { orders, employees, settings } = useData()
  const order = orders.find(
    (entry) => entry.id === orderId && entry.assignedTo === session?.userId,
  )
  usePageTitle(order ? `Job ${order.orderNumber}` : 'Job not found')
  const rider = employees.find((employee) => employee.id === session?.userId)
  const active = order ? ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status) : false

  if (!order) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title="Job not found"
          description="This order is not assigned to you or no longer exists."
          action={<Link to="/delivery/orders"><Button>Back to assigned orders</Button></Link>}
        />
      </div>
    )
  }

  return (
    <div>
      <Link to="/delivery/orders" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Assigned orders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700">Delivery job</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">{order.orderNumber}</h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          <p className="mt-1.5 text-xs text-muted">Assigned to {rider?.name ?? 'you'} · placed {formatDateTime(order.createdAt)}</p>
        </div>
        {active ? (
          <div className="w-full sm:w-64"><DeliveryOrderActions order={order} /></div>
        ) : null}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <UserRound className="h-4 w-4 text-brand-700" /> Customer
              </h2>
              <Link to={`/delivery/orders/${order.id}/customer`} className="text-[10px] font-bold text-brand-700 hover:underline">Drop details</Link>
            </div>
            <p className="mt-2 text-sm font-bold text-ink">{order.customerName}</p>
            <p className="mt-0.5 text-[11px] text-muted">{order.customerPhone}</p>
            <div className="mt-3 flex gap-2">
              <a href={`tel:${order.customerPhone}`} className="flex-1">
                <Button variant="secondary" size="sm" className="w-full"><Phone className="h-3.5 w-3.5" /> Call</Button>
              </a>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.address.line1}, ${order.address.line2 ?? ''}, ${order.address.city} ${order.address.pincode}`)}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1"
              >
                <Button variant="secondary" size="sm" className="w-full"><MapPin className="h-3.5 w-3.5" /> Open maps</Button>
              </a>
            </div>
          </Card>

          <DeliveryRouteMap order={order} live height={220} title="Route & rider position" />

          <Card className="p-4">
            <h2 className="text-sm font-bold text-ink">Order contents</h2>
            <ul className="mt-3 divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-2.5 first:pt-0">
                  <img src={item.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                    <p className="text-[10px] text-muted">{formatQuantity(item.quantity, item.unitLabel)}</p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(item.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
              <p className="text-[11px] text-muted">{pluralize(order.items.length, 'item')} · {order.address.label}</p>
              <p className="num text-base font-extrabold text-ink">{formatCurrency(order.total)}</p>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-bold text-ink">Timeline</h2>
            <div className="mt-3"><OrderTimeline timeline={order.timeline} /></div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <MapPin className="h-4 w-4 text-brand-700" /> Drop address
            </h2>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              {order.address.line1}
              {order.address.line2 ? <><br />{order.address.line2}</> : null}
              {order.address.landmark ? <><br />{order.address.landmark}</> : null}
              <br />{order.address.city} — <span className="font-bold text-ink">{order.address.pincode}</span>
            </p>
            <p className="mt-2 text-[10px] text-muted">Contact: {order.address.contactName} · {order.address.phone}</p>
          </Card>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              {order.paymentMethod === 'cod' ? (
                <Banknote className="h-4 w-4 text-amber-700" />
              ) : order.paymentMethod === 'razorpay' ? (
                <CreditCard className="h-4 w-4 text-brand-700" />
              ) : (
                <Smartphone className="h-4 w-4 text-sky-700" />
              )}
              Payment
            </h2>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-muted">{paymentMethodLabel(order.paymentMethod)}</p>
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <p className="num mt-2 text-xl font-extrabold text-ink">{formatCurrency(order.total)}</p>
            {order.paymentMethod === 'cod' ? (
              <p className="mt-1 rounded-lg bg-amber-50 p-2 text-[10px] font-semibold text-amber-900">Collect cash at handoff.</p>
            ) : order.paymentStatus === 'paid' ? (
              <p className="mt-1 rounded-lg bg-brand-50 p-2 text-[10px] leading-relaxed text-brand-900">
                Already paid online. Do not collect cash.
              </p>
            ) : (
              <p className="mt-1 rounded-lg bg-sky-50 p-2 text-[10px] leading-relaxed text-sky-900">
                Payment is still pending. Do not collect cash; ask the customer to contact the store.
              </p>
            )}
          </Card>

          {order.customerNote ? (
            <Card className="p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><MessageSquareText className="h-4 w-4 text-brand-700" /> Customer note</h2>
              <p className="mt-2 text-[11px] leading-relaxed text-ink">{order.customerNote}</p>
            </Card>
          ) : null}

          <LiveLocationShare order={order} />

          {active ? (
            <Notice tone="info" title="OTP handoff">
              The customer shows a 6-digit OTP in their app. Enter it in “Complete with OTP” only after
              handing over the order and collecting payment due.
            </Notice>
          ) : null}

          <Card className="p-4 text-[10px] leading-relaxed text-muted">
            <p className="flex items-center gap-1 font-bold text-ink"><Clock3 className="h-3.5 w-3.5" /> Status changes are manual</p>
            <p className="mt-1">GPS sharing is opt-in and stops when you close this page. Store: {settings.phone}.</p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
