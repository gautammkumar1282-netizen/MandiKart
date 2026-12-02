import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ShoppingBasket, Trash2, TriangleAlert } from 'lucide-react'
import { useCart } from '../../context/CartContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { QuantityStepper } from '../../components/ui/QuantityStepper'
import { PriceSummary } from '../../components/customer/PriceSummary'
import { SmartImage } from '../../components/ui/SmartImage'
import { formatCurrency, formatQuantity } from '../../lib/utils'

export function CartPage() {
  usePageTitle('Your cart')
  const { items, subtotal, deliveryFee, total, freeDeliveryGap, itemCount, setQuantity, removeItem, clearCart } = useCart()
  const { settings } = useData()
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()

  const stockIssues = items.filter(
    (item) =>
      item.quantity > item.product.stockQty ||
      item.quantity < Math.max(item.product.step, item.product.minOrderQty),
  )
  const hasStockIssue = stockIssues.length > 0
  const isClosed = !settings.isAcceptingOrders
  const checkoutBlocked = hasStockIssue || isClosed || items.length === 0

  if (!items.length) {
    return (
      <div className="page-container py-10 sm:py-16">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={<ShoppingBasket className="h-6 w-6" />}
            title="Your basket is empty"
            description="Add a few items and we will show the delivery charge before checkout."
            action={
              <Link to="/products"><Button>Shop fresh picks</Button></Link>
            }
          />
          <div className="mt-4 rounded-2xl border border-line bg-cream/60 p-4 text-center text-xs leading-relaxed text-muted">
            Free delivery on orders of {formatCurrency(settings.freeDeliveryThreshold)} or more.
            Otherwise the delivery fee is {formatCurrency(settings.deliveryFee)}.
          </div>
        </div>
      </div>
    )
  }

  async function handleClear() {
    const ok = await confirm({
      title: 'Clear your basket?',
      description: 'All quantities will be removed. You can add items again at any time.',
      confirmLabel: 'Clear basket',
      tone: 'danger',
    })
    if (!ok) return
    clearCart()
    toast.info('Basket cleared.')
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Your basket</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Review your basket</h1>
          <p className="mt-1 text-sm text-muted">
            {items.length} {items.length === 1 ? 'item' : 'items'} in the basket.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-muted shadow-sm transition hover:border-red-200 hover:text-tomato"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear basket
        </button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-3">
          {items.map(({ product, quantity, lineTotal }) => {
            const minimum = Math.max(product.step, product.minOrderQty)
            const overStock = quantity > product.stockQty
            const belowMinimum = quantity < minimum
            const unavailable =
              !product.isAvailable || product.isArchived || product.stockQty < minimum
            return (
              <div
                key={product.id}
                className="rounded-2xl border border-line bg-white p-3 shadow-soft sm:p-4"
              >
                <div className="flex gap-3 sm:gap-4">
                  <Link to={`/product/${product.slug}`} className="shrink-0">
                    <SmartImage
                      src={product.image}
                      alt={product.name}
                      className="h-20 w-20 rounded-xl object-cover sm:h-24 sm:w-24"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/product/${product.slug}`}
                          className="truncate text-sm font-bold text-ink hover:text-brand-800 sm:text-base"
                        >
                          {product.name}
                        </Link>
                        <p className="text-[11px] text-muted">
                          {product.hindiName} · {formatCurrency(product.price)} / {product.unitLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          removeItem(product.id)
                          toast.info(`${product.name} removed from the basket.`)
                        }}
                        className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-tomato"
                        aria-label={`Remove ${product.name} from cart`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {unavailable ? (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-tomato">
                        <TriangleAlert className="h-3.5 w-3.5" />
                        This item is no longer available. Remove it to continue.
                      </p>
                    ) : overStock ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-amber-800">
                        <TriangleAlert className="h-3.5 w-3.5" />
                        Only {formatQuantity(product.stockQty, product.unitLabel)} left.
                        <button
                          type="button"
                          onClick={() =>
                            product.stockQty < minimum
                              ? removeItem(product.id)
                              : setQuantity(product.id, product.stockQty)
                          }
                          className="font-bold underline underline-offset-2"
                        >
                          Update quantity
                        </button>
                      </div>
                    ) : belowMinimum ? (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                        <TriangleAlert className="h-3.5 w-3.5" />
                        Minimum order is {formatQuantity(minimum, product.unitLabel)}.
                      </p>
                    ) : product.stockQty <= product.lowStockThreshold ? (
                      <p className="mt-2 text-[11px] font-medium text-amber-700">
                        Low stock — {formatQuantity(product.stockQty, product.unitLabel)} available.
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                      <QuantityStepper
                        value={quantity}
                        step={product.step}
                        unitLabel={product.unitLabel}
                        max={product.stockQty}
                        min={Math.min(minimum, product.stockQty)}
                        onChange={(next) => setQuantity(product.id, next)}
                        disabled={unavailable}
                        size="sm"
                      />
                      <p className="num text-sm font-extrabold text-ink">{formatCurrency(lineTotal)}</p>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-brand-200 bg-brand-50/40 px-4 py-3">
            <p className="text-xs text-muted">Need something else from the store?</p>
            <Link to="/products" className="text-xs font-bold text-brand-700 hover:underline">
              Add more items
            </Link>
          </div>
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

          {isClosed ? (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
              Checkout is paused because the store is currently closed. Your basket will stay here.
            </p>
          ) : hasStockIssue ? (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
              Update the quantities marked above before continuing.
            </p>
          ) : null}

          <Button
            size="lg"
            className="mt-4 w-full"
            disabled={checkoutBlocked}
            title={
              checkoutBlocked
                ? isClosed
                  ? 'The store is currently closed.'
                  : hasStockIssue
                    ? 'Update the out-of-stock quantities first.'
                    : 'Add an item before checkout.'
                : undefined
            }
            onClick={() => navigate('/checkout')}
          >
            Continue to checkout <ArrowRight className="h-4 w-4" />
          </Button>
          <p className="mt-3 text-center text-[10px] leading-relaxed text-muted">
            Pay by cash on delivery, or securely online when the payment gateway is configured.
          </p>
        </aside>
      </div>
    </div>
  )
}
