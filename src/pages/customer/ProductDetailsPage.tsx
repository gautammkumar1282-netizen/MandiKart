import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronRight,
  Leaf,
  MapPin,
  ShieldCheck,
  ShoppingBasket,
  Snowflake,
  Truck,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useCart } from '../../context/CartContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { QuantityStepper } from '../../components/ui/QuantityStepper'
import { SmartImage } from '../../components/ui/SmartImage'
import { ProductCard } from '../../components/customer/ProductCard'
import { EmptyState } from '../../components/ui/EmptyState'
import { lineTotalRupees } from '../../lib/money'
import { formatCurrency, formatQuantity } from '../../lib/utils'

export function ProductDetailsPage() {
  const { slug } = useParams()
  const { products, settings } = useData()
  const product = products.find((entry) => entry.slug === slug && !entry.isArchived)
  usePageTitle(product?.name ?? 'Product not found')

  const { addItem, getQuantity } = useCart()
  const { toast } = useFeedback()
  const inCart = product ? getQuantity(product.id) : 0
  const [quantity, setQuantity] = useState(() =>
    product
      ? Math.min(product.stockQty, Math.max(product.step, product.minOrderQty))
      : 1,
  )

  const related = product
    ? products
        .filter(
          (entry) =>
            !entry.isArchived &&
            entry.id !== product.id &&
            entry.categoryId === product.categoryId,
        )
        .slice(0, 4)
    : []

  if (!product) {
    return (
      <div className="page-container py-12">
        <EmptyState
          icon={<Leaf className="h-6 w-6" />}
          title="This product is not on the shelf"
          description="It may have been archived by the store. Browse today’s products instead."
          action={<Link to="/products"><Button>Shop all products</Button></Link>}
        />
      </div>
    )
  }

  const minimum = Math.max(product.step, product.minOrderQty)
  const unavailable = !product.isAvailable || product.stockQty < minimum
  const discount =
    product.mrp && product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0
  const maxAddable = Math.max(0, product.stockQty)
  const halfKiloPrice = product.unit === 'kg' ? lineTotalRupees(product.price, 0.5) : null

  return (
    <div className="page-container py-5 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-[11px] font-medium text-muted">
        <Link to="/" className="hover:text-brand-800">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <Link to="/products" className="hover:text-brand-800">Products</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div>
          <div className="relative overflow-hidden rounded-[2rem] border border-line bg-cream">
            <SmartImage
              src={product.image}
              alt={product.name}
              className="aspect-[4/3] w-full object-cover sm:aspect-[5/4]"
            />
            <div className="absolute left-3 top-3 flex gap-2">
              {discount > 0 ? <Badge tone="red" className="bg-white/95">{discount}% off</Badge> : null}
              {product.isFeatured ? <Badge tone="green" className="bg-white/95">Fresh pick</Badge> : null}
            </div>
          </div>
          <div className="mt-4 hidden grid-cols-3 gap-3 sm:grid">
            <div className="rounded-xl border border-line bg-white p-3 text-center">
              <Snowflake className="mx-auto h-4 w-4 text-brand-700" />
              <p className="mt-1 text-[10px] font-semibold text-ink">Store it right</p>
              <p className="mt-0.5 text-[10px] leading-snug text-muted">See the storage tip below</p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3 text-center">
              <Truck className="mx-auto h-4 w-4 text-brand-700" />
              <p className="mt-1 text-[10px] font-semibold text-ink">Local delivery</p>
              <p className="mt-0.5 text-[10px] leading-snug text-muted">{settings.deliveryEstimate}</p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3 text-center">
              <ShieldCheck className="mx-auto h-4 w-4 text-brand-700" />
              <p className="mt-1 text-[10px] font-semibold text-ink">Pay your way</p>
              <p className="mt-0.5 text-[10px] leading-snug text-muted">COD or online</p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={unavailable ? 'slate' : 'lime'}>
              {unavailable ? 'Currently unavailable' : 'Available today'}
            </Badge>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">
            {product.name}
          </h1>
          <p className="mt-1 text-sm text-muted">{product.hindiName}</p>

          <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
            <p className="num text-3xl font-extrabold tracking-tight text-ink">
              {formatCurrency(product.price)}
            </p>
            <span className="pb-1 text-sm font-medium text-muted">/ {product.unitLabel}</span>
            {product.mrp && product.mrp > product.price ? (
              <span className="num pb-1 text-sm text-muted line-through">
                {formatCurrency(product.mrp)}
              </span>
            ) : null}
          </div>
          {product.stockQty > 0 ? (
            <p className="mt-1 text-xs text-muted">
              {formatQuantity(product.stockQty, product.unitLabel)} available at the store
            </p>
          ) : null}
          {halfKiloPrice !== null ? (
            <p className="mt-1 text-xs font-medium text-brand-700">
              500 g costs {formatCurrency(halfKiloPrice)} at this price.
            </p>
          ) : null}

          <p className="mt-5 text-[15px] leading-relaxed text-muted">{product.description}</p>

          <div className="mt-5 rounded-2xl border border-line bg-white p-4 shadow-soft">
            {unavailable ? (
              <Notice tone="warning" title="Not available right now">
                The store has no sellable stock of this product. Check another item or come back
                after the next stock delivery.
              </Notice>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-ink">Choose quantity</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Sold by {product.unitLabel}, in steps of{' '}
                      {formatQuantity(product.step, product.unitLabel)}. Minimum{' '}
                      {formatQuantity(minimum, product.unitLabel)}.
                    </p>
                  </div>
                  <QuantityStepper
                    value={quantity}
                    step={product.step}
                    unitLabel={product.unitLabel}
                    onChange={setQuantity}
                    min={minimum}
                    max={maxAddable}
                  />
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Button
                    size="lg"
                    className="flex-1"
                    onClick={() => {
                      addItem(product.id, quantity)
                      toast.success(`${formatQuantity(quantity, product.unitLabel)} of ${product.name} added to cart.`)
                    }}
                  >
                    <ShoppingBasket className="h-4 w-4" />
                    Add {formatQuantity(quantity, product.unitLabel)} · {formatCurrency(lineTotalRupees(product.price, quantity))}
                  </Button>
                  {inCart > 0 ? (
                    <Link to="/cart" className="sm:w-auto">
                      <Button variant="secondary" size="lg" className="w-full">
                        View cart ({formatQuantity(inCart, product.unitLabel)})
                      </Button>
                    </Link>
                  ) : null}
                </div>
                <p className="mt-3 text-center text-[10px] text-muted sm:text-left">
                  The quantity you select is the quantity you are charged.
                </p>
              </>
            )}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-cream/50 p-4">
              <p className="flex items-center gap-2 text-xs font-bold text-ink">
                <Truck className="h-4 w-4 text-brand-700" /> Delivery
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                Free on orders of ₹{settings.freeDeliveryThreshold} or more. Otherwise ₹
                {settings.deliveryFee}. We deliver within {settings.deliveryRadiusKm} km of the store.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-cream/50 p-4">
              <p className="flex items-center gap-2 text-xs font-bold text-ink">
                <MapPin className="h-4 w-4 text-brand-700" /> Sourced locally
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                {product.origin}. Bought in small lots and packed after your order is confirmed.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4 border-t border-line pt-5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Snowflake className="h-4 w-4 text-brand-700" /> Storage tip
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{product.storageTip}</p>
            </div>
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Leaf className="h-4 w-4 text-brand-700" /> How we pack
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Every item is weighed and packed at the shop after the order is placed. Prices and
                stock come from live Supabase inventory.
              </p>
            </div>
          </div>

          <Link
            to="/products"
            className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to products
          </Link>
        </div>
      </div>

      {related.length ? (
        <section className="mt-12 border-t border-line pt-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700">
                From the same shelf
              </p>
              <h2 className="mt-1 text-xl font-bold text-ink">You may also need</h2>
            </div>
            <Link to="/products" className="text-xs font-bold text-brand-700 hover:underline">
              Shop all products
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {related.map((entry) => (
              <ProductCard key={entry.id} product={entry} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
