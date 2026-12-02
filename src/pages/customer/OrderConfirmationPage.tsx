import { Link, useParams } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  MapPin,
  ReceiptText,
  ShoppingBasket,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { DeliveryOtpCard } from '../../components/customer/DeliveryOtpCard'
import { PayNowButton } from '../../components/customer/PayNowButton'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime, formatQuantity } from '../../lib/utils'

export function OrderConfirmationPage() {
  usePageTitle('Order placed')
  const { orderId } = useParams()
  const { session } = useAuth()
  const { orders, settings } = useData()
  const order = orders.find(
    (entry) => entry.id === orderId && entry.customerId === session?.userId,
  )

  if (!order) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="Order not found"
            description="This order does not exist, or it belongs to another account."
            action={<Link to="/orders"><Button>View my orders</Button></Link>}
          />
        </div>
      </div>
    )
  }

  const upiPending = order.paymentMethod === 'upi' && order.paymentStatus === 'pending'

  return (
    <div className="page-container py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Order placed.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {settings.storeName} has received your order and will confirm it shortly.
          </p>
        </div>

        <Card className="mt-6 overflow-hidden">
          <div className="border-b border-line bg-cream/60 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Order number</p>
                <p className="mt-1 text-lg font-extrabold text-ink">{order.orderNumber}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <OrderStatusBadge status={order.status} />
                <PaymentStatusBadge status={order.paymentStatus} />
              </div>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
              <Clock3 className="h-3.5 w-3.5" /> {formatDateTime(order.createdAt)}
            </p>
          </div>

          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <div>
                <p className="text-xs font-bold text-ink">{order.address.label}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {order.address.contactName} · {order.address.line1}
                  {order.address.line2 ? `, ${order.address.line2}` : ''}, {order.address.city} — {order.address.pincode}
                </p>
              </div>
            </div>

            <ul className="divide-y divide-line border-y border-line">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-2.5">
                  <img src={item.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                    <p className="text-[10px] text-muted">{formatQuantity(item.quantity, item.unitLabel)} · {formatCurrency(item.price)}</p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(item.lineTotal)}</p>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 text-xs">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num font-semibold">{formatCurrency(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="num font-semibold">{order.deliveryFee === 0 ? 'Free' : formatCurrency(order.deliveryFee)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-sm"><dt className="font-bold text-ink">Total</dt><dd className="num font-extrabold text-ink">{formatCurrency(order.total)}</dd></div>
            </dl>

            {order.paymentMethod === 'razorpay' ? (
              order.paymentStatus === 'paid' ? (
                <Notice tone="success" title="Online payment received">
                  Razorpay confirmed {formatCurrency(order.total)}. The store is preparing your order.
                  {order.gatewayPaymentId ? ` Payment id: ${order.gatewayPaymentId}.` : ''}
                </Notice>
              ) : order.status === 'cancelled' ? (
                <Notice tone="warning" title="Order cancelled">
                  This online order was cancelled. If money left your account, the store will process a
                  refund.
                </Notice>
              ) : (
                <Notice tone="warning" title="Online payment pending">
                  The order is saved but the payment has not been confirmed yet. Retry securely below.
                  {order.paymentFailureReason ? ` Last error: ${order.paymentFailureReason}` : ''}
                </Notice>
              )
            ) : order.paymentMethod === 'cod' ? (
              <Notice tone="warning" title="Cash on delivery">
                Pay {formatCurrency(order.total)} in cash when the rider arrives. The order remains
                payment-pending until the rider confirms collection.
              </Notice>
            ) : upiPending ? (
              <Notice tone="warning" title="UPI payment pending verification">
                The store will manually verify your UPI payment
                {order.upiReference ? ` against reference ${order.upiReference}` : ''}. It has not been
                marked as paid yet.
              </Notice>
            ) : (
              <Notice tone="success" title="UPI payment recorded">
                The store verified the manual UPI transfer. Current status: {order.paymentStatus}.
              </Notice>
            )}

            {order.paymentMethod === 'razorpay' &&
            order.paymentStatus === 'pending' &&
            order.status !== 'cancelled' ? (
              <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-3">
                <p className="text-xs font-bold text-ink">Complete the online payment</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Your items are reserved. Pay with UPI, a card or netbanking to confirm the order.
                </p>
                <PayNowButton order={order} className="mt-2 w-full" />
              </div>
            ) : null}

            <DeliveryOtpCard order={order} />

            <p className="text-center text-[10px] leading-relaxed text-muted">
              This order is stored in Supabase. Payment status is updated by the gateway server and the
              store — never by the browser alone. Method: {paymentMethodLabel(order.paymentMethod)}.
            </p>
          </div>
        </Card>

        <div className="mt-5">
          <DeliveryRouteMap order={order} title="Delivery location" height={220} />
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link to={`/orders/${order.id}/track`} className="flex-1">
            <Button className="w-full">Track this order <ArrowRight className="h-4 w-4" /></Button>
          </Link>
          <Link to="/orders" className="flex-1">
            <Button variant="secondary" className="w-full"><ReceiptText className="h-4 w-4" /> My orders</Button>
          </Link>
          <Link to="/products" className="flex-1">
            <Button variant="ghost" className="w-full"><ShoppingBasket className="h-4 w-4" /> Keep shopping</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
