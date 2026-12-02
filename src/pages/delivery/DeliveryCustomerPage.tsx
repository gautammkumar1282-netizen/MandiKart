import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Copy, MapPin, MessageSquareText, Phone, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Badge } from '../../components/ui/Badge'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency } from '../../lib/utils'

export function DeliveryCustomerPage() {
  const { orderId } = useParams()
  const { session } = useAuth()
  const { orders } = useData()
  const { toast } = useFeedback()
  const order = orders.find(
    (entry) => entry.id === orderId && entry.assignedTo === session?.userId,
  )
  usePageTitle(order ? `Drop for ${order.orderNumber}` : 'Customer details')

  if (!order) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title="Drop details unavailable"
          description="This order is not assigned to you or no longer exists."
          action={<Link to="/delivery/orders"><Button>Back to assigned orders</Button></Link>}
        />
      </div>
    )
  }

  const addressText = [
    order.address.line1,
    order.address.line2,
    order.address.landmark,
    order.address.city,
    order.address.pincode,
  ].filter(Boolean).join(', ')

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(addressText)
      toast.success('Address copied.')
    } catch {
      toast.error('Could not copy the address automatically.')
    }
  }

  return (
    <div>
      <Link to={`/delivery/orders/${order.id}`} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to job
      </Link>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Drop details</h1>
        <Badge tone="slate">{order.orderNumber}</Badge>
      </div>
      <p className="mb-5 text-xs text-muted">Call the customer if you cannot find the entrance. The map uses the saved pin and updates your shared position.</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><UserRound className="h-4 w-4 text-brand-700" /> Customer</h2>
          <p className="mt-3 text-lg font-extrabold text-ink">{order.customerName}</p>
          <p className="mt-1 text-sm text-muted">{order.customerPhone}</p>
          <a href={`tel:${order.customerPhone}`} className="mt-4 block">
            <Button className="w-full"><Phone className="h-4 w-4" /> Call customer</Button>
          </a>
          <a href={`tel:${order.address.phone}`} className="mt-2 block">
            <Button variant="secondary" className="w-full"><Phone className="h-4 w-4" /> Call alternate number</Button>
          </a>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Recipient on the order: {order.address.contactName}.
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><MapPin className="h-4 w-4 text-brand-700" /> Address</h2>
          <p className="mt-3 text-sm font-semibold leading-relaxed text-ink">{addressText}</p>
          <p className="mt-2 text-[10px] text-muted">Label: {order.address.label} · Pincode {order.address.pincode}</p>
          <div className="mt-4 grid gap-2">
            <Button variant="secondary" onClick={() => void copyAddress()}><Copy className="h-4 w-4" /> Copy full address</Button>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="ghost" className="w-full"><MapPin className="h-4 w-4" /> Open in maps app</Button>
            </a>
          </div>
        </Card>
      </div>

      <div className="mt-4">
        <DeliveryRouteMap order={order} live height={240} title="Drop location" />
      </div>

      {order.customerNote ? (
        <Card className="mt-4 border-amber-200 bg-amber-50 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-950"><MessageSquareText className="h-4 w-4" /> Customer note</h2>
          <p className="mt-2 text-xs leading-relaxed text-amber-950">{order.customerNote}</p>
        </Card>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-white p-3 text-[11px]">
        <span className="text-muted">Amount due at handoff</span>
        <span className="num font-extrabold text-ink">
          {order.paymentMethod === 'cod'
            ? formatCurrency(order.total)
            : order.paymentStatus === 'paid'
              ? 'Paid online · no cash'
              : `${paymentMethodLabel(order.paymentMethod)} · pending`}
        </span>
      </div>

      <p className="mt-4 rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
        The map shows the saved drop pin. Your live location is shared only while you keep the job page
        open and location sharing enabled.
      </p>
    </div>
  )
}
