import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '../../lib/business'
import type { OrderStatus, PaymentStatus } from '../../types'

type BadgeTone = 'green' | 'amber' | 'red' | 'slate' | 'blue' | 'lime'

const tones: Record<BadgeTone, string> = {
  green: 'bg-brand-50 text-brand-800 ring-brand-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  slate: 'bg-slate-50 text-slate-600 ring-slate-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  lime: 'bg-lime-50 text-lime-800 ring-lime-200',
}

export function Badge({
  children,
  tone = 'slate',
  className,
}: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const orderTones: Record<OrderStatus, BadgeTone> = {
  placed: 'amber',
  confirmed: 'blue',
  packed: 'lime',
  assigned: 'blue',
  picked_up: 'amber',
  out_for_delivery: 'amber',
  delivered: 'green',
  cancelled: 'red',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={orderTones[status]}>{ORDER_STATUS_LABELS[status]}</Badge>
}

const paymentTones: Record<PaymentStatus, BadgeTone> = {
  pending: 'amber',
  paid: 'green',
  refund_pending: 'blue',
  refunded: 'slate',
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={paymentTones[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>
}
