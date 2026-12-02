import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { formatCurrency, pluralize, relativeDay } from '../../lib/utils'
import type { Order } from '../../types'
import { OrderStatusBadge, PaymentStatusBadge } from '../ui/Badge'
import { SmartImage } from '../ui/SmartImage'

export function OrderCard({ order }: { order: Order }) {
  const itemCount = order.items.length

  return (
    <Link
      to={`/orders/${order.id}`}
      className="block min-w-0 rounded-2xl border border-line bg-white p-4 shadow-soft transition hover:border-brand-200 hover:shadow-lift"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-ink">{order.orderNumber}</p>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-muted">
            {relativeDay(order.createdAt)} · {pluralize(itemCount, 'item type')}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-base font-extrabold text-ink">{formatCurrency(order.total)}</p>
          <div className="mt-1">
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
        <div className="flex -space-x-2">
          {order.items.slice(0, 3).map((item) => (
            <SmartImage
              key={item.productId}
              src={item.image}
              alt=""
              className="h-9 w-9 rounded-full border-2 border-white object-cover"
            />
          ))}
          {order.items.length > 3 ? (
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-cream text-[10px] font-bold text-muted">
              +{order.items.length - 3}
            </span>
          ) : null}
        </div>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">
          {order.items.map((item) => item.name).join(', ')}
        </p>
        <span className="flex items-center gap-0.5 text-xs font-semibold text-brand-700">
          Details <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  )
}
