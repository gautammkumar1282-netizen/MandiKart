import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bike,
  MapPin,
  Phone,
  ReceiptText,
  Store,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { OrderTimeline } from '../../components/customer/OrderTimeline'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { DeliveryOtpCard } from '../../components/customer/DeliveryOtpCard'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime } from '../../lib/utils'

export function OrderTrackingPage() {
  const { orderId } = useParams()
  const { session } = useAuth()
  const { orders, employees, settings } = useData()
  const order = orders.find(
    (entry) => entry.id === orderId && entry.customerId === session?.userId,
  )
  usePageTitle(order ? `Track ${order.orderNumber}` : 'Order tracking')

  if (!order) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="Tracking not available"
            description="This order does not exist or belongs to another account."
            action={<Link to="/orders"><Button>View my orders</Button></Link>}
          />
        </div>
      </div>
    )
  }

  const rider = employees.find((employee) => employee.id === order.assignedTo)
  const isCancelled = order.status === 'cancelled'

  return (
    <div className="page-container py-6 sm:py-8">
      <Link
        to={`/orders/${order.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to order details
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Order tracking</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">{order.orderNumber}</h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-muted">Placed {formatDateTime(order.createdAt)} · {formatCurrency(order.total)}</p>
        </div>
        <PaymentStatusBadge status={order.paymentStatus} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="min-w-0 space-y-5">
          <DeliveryRouteMap order={order} live height={280} />
          <Card className="min-w-0 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-ink">Status timeline</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Every entry below is recorded by the store as your order moves.
              </p>
            </div>
            <Badge tone={isCancelled ? 'red' : order.status === 'delivered' ? 'green' : 'amber'}>
              {isCancelled ? 'Closed' : order.status === 'delivered' ? 'Complete' : 'In progress'}
            </Badge>
          </div>
          <div className="mt-5">
            <OrderTimeline timeline={order.timeline} />
          </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <MapPin className="h-4 w-4 text-brand-700" /> Delivery to
            </h2>
            <p className="mt-2 text-xs font-semibold text-ink">{order.address.contactName}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ''}, {order.address.city} — {order.address.pincode}
            </p>
          </Card>

          {rider ? (
            <Card className="p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Bike className="h-4 w-4 text-brand-700" /> Your delivery partner
              </h2>
              <p className="mt-2 text-sm font-semibold text-ink">{rider.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">{rider.vehicle}</p>
              <a href={`tel:${rider.phone}`} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline">
                <Phone className="h-3.5 w-3.5" /> Call rider
              </a>
            </Card>
          ) : (
            <Card className="p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Store className="h-4 w-4 text-brand-700" /> At the store
              </h2>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                A delivery partner has not been assigned yet. The owner assigns riders manually when
                an order is packed.
              </p>
            </Card>
          )}

          <DeliveryOtpCard order={order} />

          {isCancelled ? (
            <Notice tone="warning" title="Order cancelled">
              {order.cancellationReason ?? 'No cancellation reason was recorded.'}
            </Notice>
          ) : null}

          <Notice tone="info" title="Payment & live updates">
            Payment method: {paymentMethodLabel(order.paymentMethod)}. The map refreshes the rider’s
            position while the order is out for delivery; the timeline only changes when the store or
            rider takes an action.
          </Notice>

          <div className="grid gap-2">
            <Link to={`/orders/${order.id}`}>
              <Button variant="secondary" className="w-full">
                <ReceiptText className="h-4 w-4" /> Order details
              </Button>
            </Link>
            <a href={`tel:${settings.phone}`}>
              <Button variant="ghost" className="w-full">
                <Phone className="h-4 w-4" /> Call the store
              </Button>
            </a>
          </div>
        </aside>
      </div>
    </div>
  )
}
