import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, MapPin, Pencil, ShieldCheck, ShoppingBasket, TriangleAlert } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { getCheckoutAddressId, setCheckoutAddressId } from '../../lib/checkout'
import { isRazorpayConfigured } from '../../lib/razorpay'
import { CheckoutSteps } from '../../components/customer/CheckoutSteps'
import { AddressCard } from '../../components/customer/AddressCard'
import { PriceSummary } from '../../components/customer/PriceSummary'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Notice } from '../../components/ui/Notice'
import { formatCurrency, formatQuantity } from '../../lib/utils'

export function CheckoutPage() {
  usePageTitle('Checkout')
  const { session } = useAuth()
  const { items, subtotal, deliveryFee, total, freeDeliveryGap, itemCount } = useCart()
  const { addresses, settings } = useData()
  const navigate = useNavigate()

  const customerAddresses = addresses.filter((address) => address.customerId === session?.userId)
  const selectedId = getCheckoutAddressId()
  const selectedAddress =
    customerAddresses.find((address) => address.id === selectedId) ??
    customerAddresses.find((address) => address.isDefault) ??
    customerAddresses[0]

  const stockIssue = items.some((item) => {
    const minimum = Math.max(item.product.step, item.product.minOrderQty)
    return (
      !item.product.isAvailable ||
      item.product.isArchived ||
      item.product.stockQty < minimum ||
      item.quantity > item.product.stockQty ||
      item.quantity < minimum
    )
  })
  const blocked = !items.length || stockIssue || !settings.isAcceptingOrders || !selectedAddress

  if (!items.length) {
    return (
      <div className="page-container py-12">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={<ShoppingBasket className="h-6 w-6" />}
            title="There is nothing to check out"
            description="Your basket is empty. Add a few items first."
            action={<Link to="/products"><Button>Shop products</Button></Link>}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Checkout</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Almost at your door</h1>
      <p className="mt-1 text-sm text-muted">Confirm the delivery address, then choose how you want to pay.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div>
          <CheckoutSteps current={1} />
          <Card className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <MapPin className="h-4 w-4 text-brand-700" /> Delivery address
                </h2>
                <p className="mt-1 text-[11px] text-muted">We will deliver to this address.</p>
              </div>
              <Link to="/checkout/address">
                <Button variant="secondary" size="sm">
                  <Pencil className="h-3.5 w-3.5" /> Change
                </Button>
              </Link>
            </div>

            <div className="mt-4">
              {selectedAddress ? (
                <AddressCard address={selectedAddress} />
              ) : (
                <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-950">No delivery address yet</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    Add an address in our delivery area before choosing a payment method.
                  </p>
                  <Link to="/checkout/address" className="mt-3 inline-block">
                    <Button size="sm">Add an address</Button>
                  </Link>
                </div>
              )}
            </div>
          </Card>

          <Card className="mt-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Your basket</h2>
                <p className="mt-1 text-[11px] text-muted">{itemCount} item types - mixed units</p>
              </div>
              <Link to="/cart" className="text-xs font-bold text-brand-700 hover:underline">Edit basket</Link>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {items.map(({ product, quantity, lineTotal }) => (
                <li key={product.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <img src={product.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{product.name}</p>
                    <p className="text-[10px] text-muted">
                      {formatQuantity(quantity, product.unitLabel)} × {formatCurrency(product.price)}
                    </p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(lineTotal)}</p>
                </li>
              ))}
            </ul>
          </Card>

          {!settings.isAcceptingOrders ? (
            <Notice tone="warning" title="Store closed" className="mt-4">
              The store is not accepting new orders. You can return to the cart and continue later.
            </Notice>
          ) : null}
          {stockIssue ? (
            <Notice tone="warning" title="Stock changed" className="mt-4">
              Some quantities are no longer available. <Link to="/cart" className="font-bold underline underline-offset-2">Update the basket</Link> before continuing.
            </Notice>
          ) : null}
          {!selectedAddress && customerAddresses.length > 0 ? (
            <Notice tone="warning" title="Choose a delivery address" className="mt-4">
              Select one of your saved addresses to continue.
            </Notice>
          ) : null}
        </div>

        <aside className="rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-ink">Order summary</h2>
          <div className="mt-4">
            <PriceSummary
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              total={total}
              freeDeliveryGap={freeDeliveryGap}
              itemCount={itemCount}
            />
          </div>
          <Button
            className="mt-4 w-full"
            size="lg"
            disabled={blocked}
            title={
              !selectedAddress
                ? 'Choose a delivery address first.'
                : stockIssue
                  ? 'Update the basket for available quantities.'
                  : !settings.isAcceptingOrders
                    ? 'The store is currently closed.'
                    : undefined
            }
            onClick={() => {
              if (selectedAddress) setCheckoutAddressId(selectedAddress.id)
              navigate('/checkout/payment')
            }}
          >
            Continue to payment <ArrowRight className="h-4 w-4" />
          </Button>
          <p className="mt-3 text-center text-[10px] leading-relaxed text-muted">
            {isRazorpayConfigured() ? (
              <>
                <ShieldCheck className="mr-1 inline h-3 w-3 text-brand-700" />
                Secure online payment is available at the next step. Cash on delivery also works.
              </>
            ) : (
              <>
                <TriangleAlert className="mr-1 inline h-3 w-3 text-amber-600" />
                Online gateway payments are not configured yet. Cash on delivery still works.
              </>
            )}
          </p>
        </aside>
      </div>
    </div>
  )
}
