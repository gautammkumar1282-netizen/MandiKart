import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Check,
  CreditCard,
  ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { getCheckoutAddressId } from '../../lib/checkout'
import { isRazorpayConfigured, openRazorpayCheckout } from '../../lib/razorpay'
import { CheckoutSteps } from '../../components/customer/CheckoutSteps'
import { AddressCard } from '../../components/customer/AddressCard'
import { PriceSummary } from '../../components/customer/PriceSummary'
import { LeafletMap } from '../../components/map/LeafletMap'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { EmptyState } from '../../components/ui/EmptyState'
import { cn, formatCurrency } from '../../lib/utils'
import type { PaymentMethod } from '../../types'

export function CheckoutPaymentPage() {
  usePageTitle('Payment')
  const { session } = useAuth()
  const { items, subtotal, deliveryFee, total, freeDeliveryGap, itemCount, clearCart } = useCart()
  const {
    addresses,
    settings,
    placeOrder,
    startOnlinePayment,
    confirmOnlinePayment,
    cancelOrder,
  } = useData()
  const { toast } = useFeedback()
  const navigate = useNavigate()

  const customerAddresses = addresses.filter((address) => address.customerId === session?.userId)
  const savedId = getCheckoutAddressId()
  const address =
    customerAddresses.find((entry) => entry.id === savedId) ??
    customerAddresses.find((entry) => entry.isDefault) ??
    customerAddresses[0]

  const onlineAvailable = isRazorpayConfigured()
  const [method, setMethod] = useState<PaymentMethod>(onlineAvailable ? 'razorpay' : 'cod')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!items.length) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            title="Your basket is empty"
            description="Add items before choosing a payment method."
            action={<Link to="/products"><Button>Shop products</Button></Link>}
          />
        </div>
      </div>
    )
  }

  if (!address) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            title="Choose a delivery address first"
            description="Payment comes after we know where the order is going."
            action={<Link to="/checkout/address"><Button>Choose address</Button></Link>}
          />
        </div>
      </div>
    )
  }

  async function handlePlaceOrder() {
    if (!session || !address) return
    setSubmitting(true)
    setError(null)
    try {
      const order = await placeOrder({
        addressId: address.id,
        items: items.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
        paymentMethod: method,
        customerNote: note,
      })

      if (method !== 'razorpay') {
        clearCart()
        toast.success('Order placed. The store has received it.')
        navigate(`/order-confirmation/${order.id}`, { replace: true })
        return
      }

      // The order is already saved. Start the gateway order, then open the
      // secure Razorpay window.
      let checkout
      try {
        checkout = await startOnlinePayment(order.id)
      } catch (startError) {
        // Gateway/function unavailable: release the reserved stock and keep the
        // cart so the customer can choose cash on delivery instead.
        try {
          await cancelOrder(order.id, 'Online payment could not be started.', 'customer')
        } catch {
          clearCart()
          toast.error('The order was saved but online payment could not start.')
          navigate(`/orders/${order.id}`, { replace: true })
          return
        }
        setError(
          startError instanceof Error
            ? `${startError.message} Your basket is unchanged — choose cash on delivery.`
            : 'Online payment could not start. Choose cash on delivery.',
        )
        return
      }

      const outcome = await openRazorpayCheckout({
        keyId: checkout.keyId,
        gatewayOrderId: checkout.gatewayOrderId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: checkout.name,
        description: checkout.description,
        prefill: checkout.prefill ?? {
          name: order.customerName,
          contact: order.customerPhone,
        },
        notes: { sabziOrderId: order.id, orderNumber: order.orderNumber },
      })

      clearCart()

      if (outcome.status === 'success') {
        try {
          await confirmOnlinePayment({
            orderId: order.id,
            razorpayOrderId: outcome.payment.razorpay_order_id,
            razorpayPaymentId: outcome.payment.razorpay_payment_id,
            razorpaySignature: outcome.payment.razorpay_signature,
          })
          toast.success('Payment received. The store is preparing your order.')
        } catch (verifyError) {
          toast.error(
            verifyError instanceof Error
              ? verifyError.message
              : 'The payment was made but confirmation is delayed. Check the order in a minute.',
          )
        }
        navigate(`/order-confirmation/${order.id}`, { replace: true })
        return
      }

      if (outcome.status === 'dismissed') {
        toast.info('Payment window closed. Your order is saved — pay from the order page.')
        navigate(`/orders/${order.id}`, { replace: true })
        return
      }

      toast.error(outcome.message)
      navigate(`/orders/${order.id}`, { replace: true })
    } catch (placeError) {
      const message =
        placeError instanceof Error ? placeError.message : 'The order could not be placed.'
      if (/invalid input value for enum.*razorpay/i.test(message)) {
        setError('Online payments are not enabled on the server yet. Choose cash on delivery.')
      } else {
        setError(message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const canPlace =
    settings.isAcceptingOrders &&
    items.every((item) => {
      const minimum = Math.max(item.product.step, item.product.minOrderQty)
      return (
        item.product.isAvailable &&
        !item.product.isArchived &&
        item.product.stockQty >= minimum &&
        item.quantity >= minimum &&
        item.quantity <= item.product.stockQty
      )
    }) &&
    !submitting

  const online = method === 'razorpay'

  return (
    <div className="page-container py-6 sm:py-8">
      <button
        type="button"
        onClick={() => navigate('/checkout')}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to checkout
      </button>
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Checkout</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Choose how to pay</h1>
      <p className="mt-1 text-sm text-muted">
        {onlineAvailable
          ? 'Pay securely online through the gateway, or choose cash on delivery.'
          : 'Cash on delivery. Online gateway payments appear once Razorpay is configured.'}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div>
          <CheckoutSteps current={2} />
          <div className="mb-4 rounded-2xl border border-line bg-white p-3.5 shadow-soft">
            <div className="flex items-start gap-3">
              <AddressCard address={address} className="flex-1 border-0 p-0 shadow-none" />
              <Link to="/checkout/address" className="shrink-0 text-xs font-bold text-brand-700 hover:underline">
                Change
              </Link>
            </div>
            {address.latitude !== undefined && address.longitude !== undefined ? (
              <div className="mt-3">
                <LeafletMap
                  center={{ latitude: address.latitude, longitude: address.longitude }}
                  zoom={16}
                  interactive={false}
                  height={150}
                  markers={[
                    {
                      id: 'checkout-drop',
                      latitude: address.latitude,
                      longitude: address.longitude,
                      label: address.label,
                      tone: 'amber',
                    },
                  ]}
                  ariaLabel="Delivery location preview"
                />
              </div>
            ) : (
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                No map pin saved for this address.{' '}
                <Link to="/account/addresses" className="font-bold text-brand-700 hover:underline">
                  Add an exact location
                </Link>{' '}
                so the rider can find you.
              </p>
            )}
          </div>

          <div className="space-y-3" role="radiogroup" aria-label="Payment method">
            {onlineAvailable ? (
              <button
                type="button"
                role="radio"
                aria-checked={method === 'razorpay'}
                onClick={() => { setMethod('razorpay'); setError(null) }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-soft transition',
                  method === 'razorpay' ? 'border-brand-500 ring-2 ring-brand-500/10' : 'border-line hover:border-brand-300',
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <CreditCard className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">UPI / card / netbanking</span>
                    <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', method === 'razorpay' ? 'border-brand-600 bg-brand-600 text-white' : 'border-line')}>
                      {method === 'razorpay' ? <Check className="h-2.5 w-2.5" /> : null}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-muted">
                    Pay securely through Razorpay. The order is confirmed the moment the payment
                    succeeds; no cash is collected at the door.
                  </span>
                </span>
              </button>
            ) : null}

            <button
              type="button"
              role="radio"
              aria-checked={method === 'cod'}
              onClick={() => { setMethod('cod'); setError(null) }}
              className={cn(
                'flex w-full items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-soft transition',
                method === 'cod' ? 'border-brand-500 ring-2 ring-brand-500/10' : 'border-line hover:border-brand-300',
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Banknote className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">Cash on delivery</span>
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', method === 'cod' ? 'border-brand-600 bg-brand-600 text-white' : 'border-line')}>
                    {method === 'cod' ? <Check className="h-2.5 w-2.5" /> : null}
                  </span>
                </span>
                <span className="mt-1 block text-[11px] leading-relaxed text-muted">
                  Pay the rider in cash when your order arrives. The rider confirms collection in the
                  delivery app.
                </span>
              </span>
            </button>
          </div>

          {online ? (
            <Notice tone="info" title="Secure Razorpay checkout" className="mt-4">
              You will pay {formatCurrency(total)} in Razorpay’s secure window. The order is only
              confirmed after the payment succeeds. Cards, UPI and netbanking are supported. If you
              close the window, the order stays saved in My orders with a “Pay now” button.
            </Notice>
          ) : (
            <Notice tone="info" className="mt-4">
              Keep {formatCurrency(total)} ready for the rider. The order is marked paid only when cash
              collection is confirmed at delivery.
            </Notice>
          )}

          <Card className="mt-4 p-4">
            <Textarea
              label="Delivery note (optional)"
              placeholder="Gate code, landmark instructions, or a note about the order."
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, 200))}
              hint={`${note.length}/200 characters`}
              rows={2}
            />
          </Card>

          {error ? (
            <Notice tone="warning" title="Could not place the order" className="mt-4">
              {error}
            </Notice>
          ) : null}
          {!settings.isAcceptingOrders ? (
            <Notice tone="warning" title="Store closed" className="mt-4">
              The owner is not accepting new orders right now. Your basket is safe; try again later.
            </Notice>
          ) : null}
        </div>

        <aside className="rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-ink">Review the order</h2>
          <ul className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
            {items.map(({ product, quantity, lineTotal }) => (
              <li key={product.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-muted">{quantity} × {product.name}</span>
                <span className="num shrink-0 font-semibold text-ink">{formatCurrency(lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-line pt-3">
            <PriceSummary
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              total={total}
              freeDeliveryGap={freeDeliveryGap}
              itemCount={itemCount}
            />
          </div>
          <Button className="mt-4 w-full" size="lg" onClick={() => void handlePlaceOrder()} loading={submitting} disabled={!canPlace}>
            {online ? (
              <><CreditCard className="h-4 w-4" /> Pay securely · {formatCurrency(total)}</>
            ) : (
              <><ShieldCheck className="h-4 w-4" /> Place order · {formatCurrency(total)}</>
            )}
          </Button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-muted">
            {online
              ? 'The order is saved first, then Razorpay opens. Payment is verified on the server.'
              : 'Placing the order saves it to Supabase. No payment is taken on this screen.'}
          </p>
        </aside>
      </div>
    </div>
  )
}
