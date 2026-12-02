import { Truck } from 'lucide-react'
import { formatCurrency } from '../../lib/utils'
import { useData } from '../../context/DataContext'

export function PriceSummary({
  subtotal,
  deliveryFee,
  total,
  freeDeliveryGap,
  itemCount,
  className,
}: {
  subtotal: number
  deliveryFee: number
  total: number
  freeDeliveryGap: number
  itemCount?: number
  className?: string
}) {
  const { settings } = useData()
  const progress = Math.min(
    100,
    Math.round((subtotal / Math.max(1, settings.freeDeliveryThreshold)) * 100),
  )

  return (
    <div className={className}>
      <dl className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted">
            Item total{itemCount ? ` (${itemCount})` : ''}
          </dt>
          <dd className="num font-semibold text-ink">{formatCurrency(subtotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted">Delivery</dt>
          <dd className="num font-semibold">
            {deliveryFee === 0 ? (
              <span className="text-brand-700">Free</span>
            ) : (
              <span className="text-ink">{formatCurrency(deliveryFee)}</span>
            )}
          </dd>
        </div>
        <div className="border-t border-line pt-3">
          <div className="flex items-center justify-between gap-4">
            <dt className="font-bold text-ink">Total</dt>
            <dd className="num text-lg font-extrabold text-ink">{formatCurrency(total)}</dd>
          </div>
        </div>
      </dl>

      <div className="mt-4 rounded-xl bg-brand-50 p-3">
        <div className="flex items-start gap-2">
          <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
          {freeDeliveryGap > 0 ? (
            <p className="text-[11px] font-medium leading-relaxed text-brand-900">
              Add {formatCurrency(freeDeliveryGap)} more for free delivery.
            </p>
          ) : (
            <p className="text-[11px] font-semibold leading-relaxed text-brand-900">
              You have free delivery on this order.
            </p>
          )}
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Progress toward free delivery"
        >
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  )
}
