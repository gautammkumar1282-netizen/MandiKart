import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Bike,
  CheckCircle2,
  Copy,
  CreditCard,
  MapPin,
  MessageSquareText,
  PackageCheck,
  Phone,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge, OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { Select, Textarea } from '../../components/ui/Input'
import { OrderTimeline } from '../../components/customer/OrderTimeline'
import { DeliveryRouteMap } from '../../components/customer/DeliveryRouteMap'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime, formatQuantity, pluralize } from '../../lib/utils'
import type { OrderStatus } from '../../types'

const cancellable: OrderStatus[] = ['placed', 'confirmed', 'packed', 'assigned']

export function AdminOrderDetailsPage() {
  usePageTitle('Manage order')
  const { orderId } = useParams()
  const { orders, employees, assignOrder, autoAssignOrder, updateOrderStatus, markPayment, cancelOrder, settings, resetOrderOtp } = useData()
  const { toast, confirm } = useFeedback()
  const order = orders.find((entry) => entry.id === orderId)
  const [riderId, setRiderId] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)

  if (!order) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title="Order not found"
          description="This order does not exist or is not available to your account."
          action={<Link to="/admin/orders"><Button>Back to orders</Button></Link>}
        />
      </div>
    )
  }

  const currentRider = employees.find((employee) => employee.id === order.assignedTo)
  const availableRiders = employees.filter(
    (employee) => employee.isActive && (employee.isOnDuty || employee.id === order.assignedTo),
  )
  const canAssign = ['placed', 'confirmed', 'packed', 'assigned'].includes(order.status)
  const preassign = ['placed', 'confirmed'].includes(order.status)
  const selectedRider = riderId || order.assignedTo || ''
  const paymentPending = order.paymentStatus === 'pending'
  const refundPending = order.paymentStatus === 'refund_pending'

  async function handleAdvance(next: OrderStatus, title: string, description: string, confirmLabel: string) {
    if (!order) return
    const ok = await confirm({ title, description, confirmLabel })
    if (!ok) return
    try {
      await updateOrderStatus(order.id, next)
      if (next === 'packed') {
        const preassigned = employees.find((employee) => employee.id === order.assignedTo)
        try {
          if (preassigned) {
            await assignOrder(order.id, preassigned.id)
            toast.success(`Order packed and assigned to pre-assigned rider ${preassigned.name}.`)
          } else {
            const rider = await autoAssignOrder(order.id)
            toast.success(`Order packed and auto-assigned to ${rider.name}.`)
          }
        } catch (error) {
          toast.info(
            `Order packed. ${
              error instanceof Error
                ? error.message
                : 'Assign a rider manually from the delivery partner panel.'
            }`,
          )
        }
      } else {
        toast.success('Order confirmed.')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be updated.')
    }
  }

  async function handleAutoAssign() {
    if (!order) return
    try {
      const wasAssigned = Boolean(order.assignedTo)
      const rider = await autoAssignOrder(order.id)
      toast.success(
        wasAssigned
          ? `Rider changed to ${rider.name} (least busy on duty).`
          : preassign
            ? `Pre-assigned to ${rider.name} (least busy on duty). They receive the order when it is packed.`
            : `Assigned to ${rider.name} (least busy on duty).`,
      )
      setRiderId('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be assigned.')
    }
  }

  async function handleAssign() {
    if (!order || !selectedRider) return
    try {
      const wasAssigned = Boolean(order.assignedTo)
      await assignOrder(order.id, selectedRider)
      const rider = employees.find((employee) => employee.id === selectedRider)
      const name = rider?.name ?? 'delivery partner'
      toast.success(
        wasAssigned
          ? `Rider changed to ${name}.`
          : preassign
            ? `Pre-assigned to ${name}. They receive the order when it is packed.`
            : `Assigned to ${name}.`,
      )
      setRiderId('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be assigned.')
    }
  }

  async function handlePayment() {
    if (!order) return
    const ok = await confirm({
      title: order.paymentStatus === 'refund_pending' ? 'Mark refund as completed?' : 'Mark payment as received?',
      description:
        order.paymentStatus === 'refund_pending'
          ? 'Confirm that the refund was actually paid to the customer outside the app. This only updates the payment ledger.'
          : order.paymentMethod === 'razorpay'
            ? 'Check the Razorpay dashboard first. The gateway webhook normally marks this paid automatically; only override after confirming the capture.'
            : order.paymentMethod === 'upi'
              ? 'Confirm that the UPI transfer reached the store account and the reference was checked.'
              : 'Confirm that the cash was collected. This updates the payment ledger.',
      confirmLabel: order.paymentStatus === 'refund_pending' ? 'Refund completed' : 'Payment received',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await markPayment(order.id, refundPending ? 'refunded' : 'paid')
      toast.success(refundPending ? 'Refund marked completed.' : 'Payment marked received.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Payment could not be updated.')
    }
  }

  async function handleCancel() {
    if (!order) return
    if (!reason.trim()) {
      setCancelError('Add a cancellation reason.')
      return
    }
    try {
      await cancelOrder(order.id, reason, 'admin')
      setCancelOpen(false)
      setReason('')
      toast.info('Order cancelled and reserved stock restored.')
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'The order could not be cancelled.')
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  async function handleResetOtp() {
    if (!order) return
    const ok = await confirm({
      title: 'Reset the delivery OTP?',
      description:
        'A fresh 6-digit code will replace the current one and the old code stops working immediately. The customer sees the new code in their app.',
      confirmLabel: 'Reset OTP',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await resetOrderOtp(order.id)
      toast.success('A new delivery OTP was generated.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The OTP could not be reset.')
    }
  }

  const otpResettable = ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status)

  return (
    <div>
      <Link
        to="/admin/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All orders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700">Manage order</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{order.orderNumber}</h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Placed {formatDateTime(order.createdAt)} · {pluralize(order.items.length, 'item')} · {formatCurrency(order.total)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.status === 'placed' ? (
            <Button onClick={() => void handleAdvance('confirmed', 'Confirm order?', 'This tells the customer the store has accepted the order.', 'Confirm order')}>
              <CheckCircle2 className="h-4 w-4" /> Confirm order
            </Button>
          ) : null}
          {order.status === 'confirmed' ? (
            <Button onClick={() => void handleAdvance('packed', 'Mark order packed?', 'Use this once the order is weighed, packed and ready for a rider.', 'Mark packed')}>
              <PackageCheck className="h-4 w-4" /> Mark packed
            </Button>
          ) : null}
          {['placed', 'confirmed', 'packed'].includes(order.status) ? (
            <a href="#assign-rider">
              <Button variant={order.assignedTo ? 'secondary' : 'primary'}>
                <Bike className="h-4 w-4" /> {order.assignedTo ? 'Change rider' : 'Assign rider'}
              </Button>
            </a>
          ) : null}
          {order.status === 'assigned' ? (
            <a href="#assign-rider">
              <Button variant="secondary"><Bike className="h-4 w-4" /> Change rider</Button>
            </a>
          ) : null}
          {cancellable.includes(order.status) ? (
            <Button variant="secondary" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> Cancel
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1fr_370px] xl:items-start">
        <div className="min-w-0 space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Items</h2>
            <ul className="mt-3 divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-3 first:pt-0">
                  <img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink">{item.name}</p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {formatQuantity(item.quantity, item.unitLabel)} · {formatCurrency(item.price)} / {item.unitLabel}
                    </p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(item.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-2 border-t border-line pt-3 text-xs">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num font-semibold">{formatCurrency(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Delivery fee</dt><dd className="num font-semibold">{order.deliveryFee ? formatCurrency(order.deliveryFee) : 'Free'}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-sm"><dt className="font-bold text-ink">Total</dt><dd className="num font-extrabold text-ink">{formatCurrency(order.total)}</dd></div>
            </dl>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <MapPin className="h-4 w-4 text-brand-700" /> Customer & delivery
              </h2>
              <Link to={`/admin/customers?q=${order.customerPhone}`} className="text-[10px] font-bold text-brand-700 hover:underline">
                Customer record
              </Link>
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold text-ink">{order.customerName}</p>
                <a href={`tel:${order.customerPhone}`} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline">
                  <Phone className="h-3 w-3" /> {order.customerPhone}
                </a>
                <p className="mt-3 text-[10px] font-bold uppercase tracking-wide text-muted">Delivery address</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {order.address.label} · {order.address.contactName}<br />
                  {order.address.line1}
                  {order.address.line2 ? <><br />{order.address.line2}</> : null}
                  {order.address.landmark ? <><br />{order.address.landmark}</> : null}
                  <br />{order.address.city} — {order.address.pincode}
                </p>
                <button
                  type="button"
                  onClick={() => void copy(`${order.address.line1}, ${order.address.line2 ?? ''}, ${order.address.city} ${order.address.pincode}`, 'Address')}
                  className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-muted hover:text-brand-700"
                >
                  <Copy className="h-3 w-3" /> Copy address
                </button>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Delivery note</p>
                {order.customerNote ? (
                  <div className="mt-1 rounded-xl bg-cream p-3">
                    <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink">
                      <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
                      {order.customerNote}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 rounded-xl bg-cream p-3 text-[11px] text-muted">No delivery note.</p>
                )}
                <div className="mt-3 rounded-xl border border-line bg-cream/60 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Handoff verification</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    The customer shows a private OTP to the assigned rider. Store staff cannot read
                    the OTP; it is verified on the server before delivery is completed.
                  </p>
                  {otpResettable ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-2 w-full"
                      onClick={() => void handleResetOtp()}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset delivery OTP
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>

          <DeliveryRouteMap order={order} live height={240} title="Store, drop & rider" />

          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Status timeline</h2>
            <p className="mt-1 text-[11px] text-muted">Every entry is written when the store or rider acts.</p>
            <div className="mt-4">
              <OrderTimeline timeline={order.timeline} />
            </div>
            {order.status === 'cancelled' && order.cancellationReason ? (
              <Notice tone="warning" title="Cancellation reason" className="mt-4">
                {order.cancellationReason}
              </Notice>
            ) : null}
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card className="p-4" id="assign-rider">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Bike className="h-4 w-4 text-brand-700" /> Delivery partner
              </h2>
              {currentRider ? <Badge tone={currentRider.isOnDuty ? 'green' : 'slate'}>{currentRider.isOnDuty ? 'On duty' : 'Off duty'}</Badge> : null}
            </div>

            {currentRider ? (
              <div className="mt-3 rounded-xl bg-cream p-3">
                <p className="text-xs font-bold text-ink">{currentRider.name}</p>
                <p className="mt-0.5 text-[10px] text-muted">{currentRider.vehicle} · {currentRider.phone}</p>
                <a href={`tel:${currentRider.phone}`} className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-brand-700 hover:underline">
                  <Phone className="h-3 w-3" /> Call rider
                </a>
                {preassign ? (
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    Pre-assigned. They receive the job when you pack this order.
                  </p>
                ) : order.status === 'assigned' ? (
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    You can change the rider until they confirm pickup.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {order.status === 'packed'
                  ? 'Packed and ready. Pick an on-duty rider below, or let the store choose the least busy one.'
                  : preassign
                    ? 'No rider assigned yet. Pre-assign a delivery partner now; they receive the order when it is packed.'
                    : 'No rider is assigned to this order yet.'}
              </p>
            )}

            {canAssign ? (
              <div className="mt-3 space-y-2">
                <Select
                  label={
                    preassign
                      ? currentRider
                        ? 'Change pre-assigned rider'
                        : 'Pre-assign a rider'
                      : currentRider
                        ? 'Change rider to'
                        : 'Choose a rider'
                  }
                  value={selectedRider}
                  onChange={(event) => setRiderId(event.target.value)}
                >
                  <option value="">Choose an on-duty rider</option>
                  {availableRiders.map((rider) => (
                    <option key={rider.id} value={rider.id}>
                      {rider.name} · {rider.vehicle}{rider.isOnDuty ? '' : ' (off duty)'}
                    </option>
                  ))}
                </Select>
                {!availableRiders.length ? (
                  <Notice tone="warning">No riders are on duty. Update availability in Employees first.</Notice>
                ) : null}
                <Button className="w-full" onClick={handleAssign} disabled={!selectedRider || selectedRider === order.assignedTo}>
                  {currentRider ? 'Change rider' : preassign ? 'Pre-assign rider' : 'Assign rider'}
                </Button>
                <Button variant="secondary" className="w-full" onClick={() => void handleAutoAssign()}>
                  <Sparkles className="h-4 w-4" />
                  {currentRider
                    ? 'Auto-change to least busy rider'
                    : preassign
                      ? 'Auto pre-assign least busy rider'
                      : 'Auto-assign least busy rider'}
                </Button>
                {preassign ? (
                  <p className="text-[10px] leading-relaxed text-muted">
                    The rider sees the job after you pack the order. You can change the rider until pickup.
                  </p>
                ) : null}
              </div>
            ) : null}

            {order.status === 'assigned' ? (
              <p className="mt-3 rounded-lg bg-sky-50 p-2.5 text-[10px] leading-relaxed text-sky-900">
                The rider confirms pickup and starts delivery from the delivery workspace.
              </p>
            ) : null}
          </Card>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              {order.paymentMethod === 'cod' ? (
                <Banknote className="h-4 w-4 text-brand-700" />
              ) : order.paymentMethod === 'razorpay' ? (
                <CreditCard className="h-4 w-4 text-brand-700" />
              ) : (
                <Smartphone className="h-4 w-4 text-brand-700" />
              )}
              Payment
            </h2>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted">{paymentMethodLabel(order.paymentMethod)}</span>
                <PaymentStatusBadge status={order.paymentStatus} />
              </div>
              <p className="num text-xl font-extrabold text-ink">{formatCurrency(order.total)}</p>
              {order.upiReference ? (
                <p className="text-[10px] text-muted">Reference: <span className="font-mono text-ink">{order.upiReference}</span></p>
              ) : null}
              {order.gatewayPaymentId ? (
                <p className="break-all text-[10px] text-muted">
                  Gateway payment: <span className="font-mono text-ink">{order.gatewayPaymentId}</span>
                </p>
              ) : null}
              {order.gatewayOrderId ? (
                <p className="break-all text-[10px] text-muted">
                  Gateway order: <span className="font-mono text-ink">{order.gatewayOrderId}</span>
                </p>
              ) : null}
              {order.paymentFailureReason && order.paymentStatus !== 'paid' ? (
                <p className="rounded-lg bg-red-50 p-2 text-[10px] font-semibold text-red-700">
                  Last error: {order.paymentFailureReason}
                </p>
              ) : null}
              {paymentPending || refundPending ? (
                <Button
                  variant={refundPending ? 'secondary' : 'soft'}
                  className="mt-1 w-full"
                  onClick={() => void handlePayment()}
                >
                  <ShieldCheck className="h-4 w-4" />
                  {refundPending ? 'Mark refund completed' : 'Mark payment received'}
                </Button>
              ) : (
                <p className="rounded-lg bg-brand-50 p-2.5 text-[10px] leading-relaxed text-brand-900">
                  {order.paymentStatus === 'paid'
                    ? 'Payment is recorded as received in the payment ledger.'
                    : 'Refund is recorded as completed in the payment ledger.'}
                </p>
              )}
              <p className="text-[9px] leading-relaxed text-muted">
                Online payments are verified by the Razorpay server; cash and manual UPI still need
                owner verification. This ledger never moves real money by itself.
              </p>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Truck className="h-4 w-4 text-brand-700" /> Store actions
            </h2>
            <div className="mt-2 space-y-2 text-[10px] leading-relaxed text-muted">
              <p>Store: {settings.storeName}</p>
              <p>{settings.address}</p>
              <p>{settings.phone} · {settings.openingHours}</p>
            </div>
            <Link to="/admin/delivery" className="mt-3 block">
              <Button variant="secondary" size="sm" className="w-full">Open delivery board</Button>
            </Link>
          </Card>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancel ${order.orderNumber}?`}
        description="Reserved stock will be returned to inventory. Paid orders move to refund pending; no money moves automatically."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep order</Button>
            <Button variant="danger" onClick={handleCancel}>Cancel order</Button>
          </div>
        }
      >
        <Textarea
          label="Cancellation reason"
          placeholder="Why is the store cancelling this order?"
          value={reason}
          onChange={(event) => { setReason(event.target.value); setCancelError(null) }}
          error={cancelError ?? undefined}
          rows={3}
          required
        />
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          This is only possible before the rider starts delivery. The customer sees the reason in
          their order timeline.
        </p>
      </Modal>
    </div>
  )
}
