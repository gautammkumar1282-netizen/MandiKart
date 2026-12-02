import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Bike,
  CreditCard,
  MapPin,
  MessageSquareText,
  Phone,
  RefreshCw,
  ReceiptText,
  Smartphone,
  Truck,
  XCircle,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge, OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { Textarea } from '../../components/ui/Input'
import { DeliveryOtpCard } from '../../components/customer/DeliveryOtpCard'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { PayNowButton } from '../../components/customer/PayNowButton'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime, formatQuantity } from '../../lib/utils'

const cancellableStatuses = ['placed', 'confirmed', 'packed', 'assigned']

export function OrderDetailsPage() {
  const { orderId } = useParams()
  const { session } = useAuth()
  const { orders, employees, settings, products, cancelOrder } = useData()
  const { addItem } = useCart()
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()

  const order = orders.find(
    (entry) => entry.id === orderId && entry.customerId === session?.userId,
  )
  usePageTitle(order ? `Order ${order.orderNumber}` : 'Order not found')

  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)

  if (!order) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="Order not found"
            description="This order is not available or belongs to another account."
            action={<Link to="/orders"><Button>Back to my orders</Button></Link>}
          />
        </div>
      </div>
    )
  }

  const rider = employees.find((employee) => employee.id === order.assignedTo)
  const cancellable = cancellableStatuses.includes(order.status)
  const active = !['delivered', 'cancelled'].includes(order.status)

  async function handleCancel() {
    if (!order) return
    if (!reason.trim()) {
      setCancelError('Add a short cancellation reason.')
      return
    }
    const ok = await confirm({
      title: 'Cancel this order?',
      description:
        order.paymentStatus === 'paid'
          ? 'The order will be cancelled and the payment will be marked as refund pending. Refunds are processed by the store or the payment gateway.'
          : 'The order will be cancelled and the reserved stock will be returned to the store.',
      confirmLabel: 'Cancel order',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await cancelOrder(order.id, reason, 'customer')
      setCancelOpen(false)
      setReason('')
      toast.info('Order cancelled.')
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'The order could not be cancelled.')
    }
  }

  function handleReorder() {
    if (!order) return
    let added = 0
    for (const item of order.items) {
      const product = products.find((entry) => entry.id === item.productId)
      if (product && product.isAvailable && !product.isArchived && product.stockQty > 0) {
        addItem(product.id, Math.min(item.quantity, product.stockQty))
        added += 1
      }
    }
    if (!added) {
      toast.error('None of these items are available right now.')
      return
    }
    toast.success('Available items added to your basket.')
    navigate('/cart')
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <Link
        to="/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All orders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{order.orderNumber}</h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-muted">Placed {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active ? (
            <Link to={`/orders/${order.id}/track`}>
              <Button><Truck className="h-4 w-4" /> Track order</Button>
            </Link>
          ) : (
            <Button variant="secondary" onClick={handleReorder}>
              <RefreshCw className="h-4 w-4" /> Reorder
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-ink">Items in this order</h2>
              <Badge tone="slate">{order.items.length} types</Badge>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-3 first:pt-1">
                  <img src={item.image} alt="" className="h-14 w-14 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{item.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatQuantity(item.quantity, item.unitLabel)} · {formatCurrency(item.price)} / {item.unitLabel}
                    </p>
                  </div>
                  <p className="num text-sm font-bold text-ink">{formatCurrency(item.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-2 border-t border-line pt-3 text-xs">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num font-semibold">{formatCurrency(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="num font-semibold">{order.deliveryFee === 0 ? 'Free' : formatCurrency(order.deliveryFee)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-sm"><dt className="font-bold text-ink">Total</dt><dd className="num font-extrabold text-ink">{formatCurrency(order.total)}</dd></div>
            </dl>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <MapPin className="h-4 w-4 text-brand-700" /> Delivery address
            </h2>
            <p className="mt-2 text-sm font-semibold text-ink">{order.address.contactName}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ''}
              {order.address.landmark ? `, ${order.address.landmark}` : ''}, {order.address.city} — {order.address.pincode}
            </p>
            <p className="mt-1 text-xs text-muted">{order.address.phone}</p>
            {order.customerNote ? (
              <div className="mt-3 rounded-xl bg-cream p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                  <MessageSquareText className="h-3 w-3" /> Delivery note
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink">{order.customerNote}</p>
              </div>
            ) : null}
          </Card>

          <DeliveryRouteMap order={order} live height={240} />
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="text-sm font-bold text-ink">Payment</h2>
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-xs text-muted">
                  {order.paymentMethod === 'cod' ? (
                    <Banknote className="h-4 w-4" />
                  ) : order.paymentMethod === 'razorpay' ? (
                    <CreditCard className="h-4 w-4" />
                  ) : (
                    <Smartphone className="h-4 w-4" />
                  )}
                  {paymentMethodLabel(order.paymentMethod)}
                </span>
                <PaymentStatusBadge status={order.paymentStatus} />
              </div>
              {order.upiReference ? (
                <p className="text-[11px] text-muted">Reference: <span className="font-mono text-ink">{order.upiReference}</span></p>
              ) : null}
              {order.gatewayPaymentId ? (
                <p className="text-[11px] text-muted">Gateway payment: <span className="break-all font-mono text-ink">{order.gatewayPaymentId}</span></p>
              ) : null}
              <p className="text-[10px] leading-relaxed text-muted">
                {order.paymentMethod === 'cod'
                  ? 'Cash is recorded as paid only when the rider confirms collection.'
                  : order.paymentMethod === 'razorpay'
                    ? order.paymentStatus === 'paid'
                      ? 'Paid online through Razorpay. The payment was verified on the server.'
                      : 'The online payment is still pending. Retry below; the store cannot collect cash for this order.'
                    : 'UPI payments are verified by the store manually.'}
              </p>
              {order.paymentFailureReason && order.paymentStatus !== 'paid' ? (
                <p className="rounded-lg bg-red-50 p-2 text-[10px] font-semibold text-red-700">
                  Last payment error: {order.paymentFailureReason}
                </p>
              ) : null}
              {order.paymentMethod === 'razorpay' &&
              order.paymentStatus === 'pending' &&
              order.status !== 'cancelled' ? (
                <PayNowButton order={order} size="sm" className="w-full" />
              ) : null}
            </div>
          </Card>

          {rider ? (
            <Card className="p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Bike className="h-4 w-4 text-brand-700" /> Delivery partner
              </h2>
              <p className="mt-2 text-sm font-semibold text-ink">{rider.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">{rider.vehicle}</p>
              <a href={`tel:${rider.phone}`} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline">
                <Phone className="h-3.5 w-3.5" /> Call rider
              </a>
            </Card>
          ) : null}

          <DeliveryOtpCard order={order} />

          <Link to={`/orders/${order.id}/track`} className="block">
            <Button variant="secondary" className="w-full">
              <Truck className="h-4 w-4" /> View status timeline
            </Button>
          </Link>

          {cancellable ? (
            <Button variant="ghost" className="w-full text-muted hover:text-tomato" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> Cancel order
            </Button>
          ) : null}

          {order.status === 'cancelled' ? (
            <Notice tone="warning" title="Order cancelled">
              {order.cancellationReason ?? 'No reason was recorded.'}
              {order.paymentStatus === 'refund_pending' ? ' A refund is recorded as pending in the store payment log.' : ''}
            </Notice>
          ) : null}

          <p className="px-1 text-[10px] leading-relaxed text-muted">
            Order data is synced with Supabase. Map positions and payment status update from the
            server, not from this browser.
          </p>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this order?"
        description="This updates the Supabase order. Paid orders are marked refund pending; no money moves automatically."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep order</Button>
            <Button variant="danger" onClick={handleCancel}>Cancel order</Button>
          </div>
        }
      >
        <Textarea
          label="Reason for cancelling"
          placeholder="Tell the store why"
          value={reason}
          onChange={(event) => { setReason(event.target.value); setCancelError(null) }}
          error={cancelError ?? undefined}
          rows={3}
          required
        />
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Orders can only be cancelled before a rider starts delivery. After pickup, please call the
          store at {settings.phone}.
        </p>
      </Modal>
    </div>
  )
}
