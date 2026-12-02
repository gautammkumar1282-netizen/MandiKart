import { Link } from 'react-router-dom'
import { Plus, ShoppingBag } from 'lucide-react'
import { useCart } from '../../context/CartContext'
import { cn, formatCurrency, formatQuantity } from '../../lib/utils'
import type { Product } from '../../types'
import { Badge } from '../ui/Badge'
import { SmartImage } from '../ui/SmartImage'
import { QuantityStepper } from '../ui/QuantityStepper'

export function ProductCard({ product, className }: { product: Product; className?: string }) {
  const { getQuantity, addItem, incrementItem, decrementItem } = useCart()
  const quantity = getQuantity(product.id)
  const discount =
    product.mrp && product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0
  const unavailable =
    !product.isAvailable ||
    product.isArchived ||
    product.stockQty < Math.max(product.step, product.minOrderQty)

  return (
    <article
      className={cn(
        'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift',
        className,
      )}
    >
      <Link
        to={`/product/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden bg-cream"
        aria-label={`View ${product.name}`}
      >
        <SmartImage
          src={product.image}
          alt={product.name}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {unavailable ? (
            <Badge tone="slate" className="bg-white/95">
              Out of stock
            </Badge>
          ) : discount > 0 ? (
            <Badge tone="red" className="bg-white/95">
              {discount}% off
            </Badge>
          ) : product.isFeatured ? (
            <Badge tone="green" className="bg-white/95">
              Fresh pick
            </Badge>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={`/product/${product.slug}`}
              className="block truncate text-sm font-bold text-ink hover:text-brand-800"
            >
              {product.name}
            </Link>
            <p className="mt-0.5 truncate text-[11px] text-muted">{product.hindiName}</p>
          </div>
          {product.stockQty > 0 && product.stockQty <= product.lowStockThreshold ? (
            <span className="shrink-0 text-[10px] font-semibold text-amber-700">
              Only {formatQuantity(product.stockQty, product.unitLabel)}
            </span>
          ) : null}
        </div>

        <div className="mt-2 flex items-baseline gap-1.5">
          <p className="num text-base font-extrabold tracking-tight text-ink">
            {formatCurrency(product.price)}
          </p>
          <span className="text-[10px] font-medium text-muted">/ {product.unitLabel}</span>
          {product.mrp && product.mrp > product.price ? (
            <span className="num text-[10px] text-muted line-through">
              {formatCurrency(product.mrp)}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <span className="text-[10px] font-medium text-brand-700">
            {product.minOrderQty > product.step
              ? `Min ${formatQuantity(product.minOrderQty, product.unitLabel)}`
              : 'Fresh today'}
          </span>
          {quantity > 0 ? (
            <QuantityStepper
              value={quantity}
              step={product.step}
              unitLabel={product.unitLabel}
              max={product.stockQty}
              onChange={(next) => {
                if (next <= 0) decrementItem(product.id)
                else if (next > quantity) incrementItem(product.id)
                else decrementItem(product.id)
              }}
              size="sm"
              disabled={unavailable}
              disabledReason="This item is currently unavailable."
            />
          ) : (
            <button
              type="button"
              onClick={() => addItem(product.id)}
              disabled={unavailable}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition-colors',
                unavailable
                  ? 'cursor-not-allowed bg-cream text-muted'
                  : 'bg-brand-700 text-white hover:bg-brand-800',
              )}
              title={unavailable ? 'This item is currently unavailable.' : undefined}
            >
              {unavailable ? <ShoppingBag className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {unavailable ? 'Unavailable' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
