import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  Clock3,
  MapPin,
  PackageCheck,
  Phone,
  Plus,
  Sparkles,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge, OrderStatusBadge } from '../../components/ui/Badge'
import { StatCard } from '../../components/ui/StatCard'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { formatCurrency, formatDateTime, pluralize } from '../../lib/utils'

const inTransit = ['assigned', 'picked_up', 'out_for_delivery']

export function AdminDeliveryPage() {
  usePageTitle('Delivery board')
  const { orders, employees, assignOrder, autoAssignOrder, autoAssignPackedOrders, toggleEmployeeDuty } = useData()
  const { toast } = useFeedback()
  const [assigningOrderId, setAssigningOrderId] = useState<string | null>(null)
  const [chosenRider, setChosenRider] = useState('')
  const [autoBusy, setAutoBusy] = useState(false)

  const activeRiders = employees.filter((employee) => employee.isActive)
  const onDuty = activeRiders.filter((employee) => employee.isOnDuty)
  const unassignedPacked = orders.filter((order) => order.status === 'packed')
  const transitOrders = orders.filter((order) => inTransit.includes(order.status))
  const deliveredToday = orders.filter(
    (order) =>
      order.status === 'delivered' &&
      new Date(order.updatedAt).toDateString() === new Date().toDateString(),
  )
  const assigningOrder = orders.find((order) => order.id === assigningOrderId)
  const assignableRiders = onDuty
  const assigningRider = employees.find((employee) => employee.id === assigningOrder?.assignedTo)
  const modalRiders =
    assigningRider && !assignableRiders.some((rider) => rider.id === assigningRider.id)
      ? [...assignableRiders, assigningRider]
      : assignableRiders

  function openAssign(id: string) {
    setAssigningOrderId(id)
    setChosenRider(orders.find((order) => order.id === id)?.assignedTo ?? '')
  }

  async function handleAssign() {
    if (!assigningOrder || !chosenRider) return
    try {
      const wasAssigned = Boolean(assigningOrder.assignedTo)
      await assignOrder(assigningOrder.id, chosenRider)
      const rider = employees.find((employee) => employee.id === chosenRider)
      toast.success(
        `${assigningOrder.orderNumber} ${wasAssigned ? 'changed to' : 'assigned to'} ${rider?.name ?? 'rider'}.`,
      )
      setAssigningOrderId(null)
      setChosenRider('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be assigned.')
    }
  }

  async function handleAutoAssign(orderId: string) {
    const order = orders.find((entry) => entry.id === orderId)
    if (!order) return
    try {
      const wasAssigned = Boolean(order.assignedTo)
      const rider = await autoAssignOrder(orderId)
      toast.success(
        `${order.orderNumber} ${wasAssigned ? 'changed to' : 'auto-assigned to'} ${rider.name} (least busy).`,
      )
      setAssigningOrderId(null)
      setChosenRider('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be assigned.')
    }
  }

  async function handleAutoAssignAll() {
    setAutoBusy(true)
    try {
      const assigned = await autoAssignPackedOrders()
      toast.success(
        assigned.length === 1
          ? `Auto-assigned ${assigned[0].order.orderNumber} to ${assigned[0].rider.name}.`
          : `Auto-assigned ${assigned.length} orders to the least busy riders.`,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The orders could not be assigned.')
    } finally {
      setAutoBusy(false)
    }
  }

  async function handleDuty(id: string, name: string, onDutyNow: boolean) {
    try {
      await toggleEmployeeDuty(id)
      toast.success(onDutyNow ? `${name} is now off duty.` : `${name} is now on duty.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Duty status could not be updated.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Delivery board"
        description="Auto-assign packed orders to the least busy on-duty rider, or pick a rider yourself. You can change the rider until pickup."
        actions={
          <div className="flex flex-wrap gap-2">
            {unassignedPacked.length ? (
              <Button onClick={() => void handleAutoAssignAll()} disabled={autoBusy || !onDuty.length}>
                <Sparkles className="h-4 w-4" />
                {autoBusy ? 'Auto-assigning…' : 'Auto-assign all'}
              </Button>
            ) : null}
            <Link to="/admin/employees">
              <Button variant="secondary"><Plus className="h-4 w-4" /> Manage riders</Button>
            </Link>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="On duty" value={`${onDuty.length}/${activeRiders.length}`} hint="Active delivery employees" icon={<UserCheck className="h-4 w-4" />} />
        <StatCard label="Needs a rider" value={unassignedPacked.length} hint="Packed orders with no assignment" icon={<PackageCheck className="h-4 w-4" />} tone={unassignedPacked.length ? 'amber' : 'slate'} />
        <StatCard label="On the road" value={transitOrders.length} hint="Assigned, picked up or out for delivery" icon={<Truck className="h-4 w-4" />} tone="blue" />
        <StatCard label="Delivered today" value={deliveredToday.length} hint="Completed with OTP verification" icon={<CheckCircle2 className="h-4 w-4" />} tone="green" />
      </div>

      {unassignedPacked.length ? (
        <Card className="mb-5 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-ink">Packed, waiting for a rider</h2>
              <p className="mt-0.5 text-[11px] text-muted">Assign these orders now so riders can pick them up.</p>
            </div>
            <Badge tone="amber">{pluralize(unassignedPacked.length, 'order')}</Badge>
          </div>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            {unassignedPacked.map((order) => (
              <div key={order.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/admin/orders/${order.id}`} className="text-xs font-bold text-ink hover:underline">{order.orderNumber}</Link>
                    <p className="mt-0.5 text-[10px] text-muted">{formatDateTime(order.createdAt)}</p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(order.total)}</p>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {order.address.line1}, {order.address.city} — {order.address.pincode}
                </p>
                <p className="mt-1 text-[10px] text-muted">{order.customerName} · {order.customerPhone}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="flex-1" onClick={() => openAssign(order.id)} disabled={!onDuty.length}>
                    <Bike className="h-3.5 w-3.5" /> Assign rider
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleAutoAssign(order.id)}
                    disabled={!onDuty.length}
                    aria-label={`Auto-assign ${order.orderNumber}`}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Auto
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {!onDuty.length ? (
            <div className="px-4 pb-4">
              <Notice tone="warning" title="No riders on duty">
                Mark at least one active rider as on duty below before assigning these orders.
              </Notice>
            </div>
          ) : null}
        </Card>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1.05fr_1.35fr] xl:items-start">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Users className="h-4 w-4 text-brand-700" /> Team availability
              </h2>
              <p className="mt-0.5 text-[10px] text-muted">Toggle duty status. Off-duty riders cannot be assigned.</p>
            </div>
          </div>
          <div className="divide-y divide-line">
            {activeRiders.map((rider) => {
              const riderActive = orders.filter((order) => order.assignedTo === rider.id && inTransit.includes(order.status))
              const riderDelivered = orders.filter(
                (order) =>
                  order.assignedTo === rider.id &&
                  order.status === 'delivered' &&
                  new Date(order.updatedAt).toDateString() === new Date().toDateString(),
              )
              return (
                <div key={rider.id} className="p-3.5">
                  <div className="flex items-start gap-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${rider.isOnDuty ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500'}`}>
                      {rider.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-ink">{rider.name}</p>
                        <Badge tone={rider.isOnDuty ? 'green' : 'slate'}>{rider.isOnDuty ? 'On duty' : 'Off duty'}</Badge>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted">{rider.vehicle}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-muted">
                        <span>{pluralize(riderActive.length, 'active job')}</span>
                        <span>{riderDelivered.length} delivered today</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rider.isOnDuty}
                      onClick={() => handleDuty(rider.id, rider.name, rider.isOnDuty)}
                      className={`relative h-5 w-9 shrink-0 rounded-full transition ${rider.isOnDuty ? 'bg-brand-600' : 'bg-slate-300'}`}
                      aria-label={`Toggle duty for ${rider.name}`}
                    >
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${rider.isOnDuty ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                  </div>
                  {riderActive.length ? (
                    <div className="mt-2 space-y-1 pl-12">
                      {riderActive.map((order) => (
                        <Link key={order.id} to={`/admin/orders/${order.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-cream/60 px-2 py-1.5 text-[10px] hover:bg-cream">
                          <span className="font-semibold text-ink">{order.orderNumber}</span>
                          <span className="text-muted">{order.address.pincode}</span>
                          <OrderStatusBadge status={order.status} />
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          <Link to="/admin/employees" className="flex items-center justify-between border-t border-line px-4 py-3 text-[11px] font-bold text-brand-700 hover:bg-cream/50">
            Manage delivery employees <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Bike className="h-4 w-4 text-brand-700" /> Active deliveries
              </h2>
              <p className="mt-0.5 text-[10px] text-muted">Orders currently with a rider.</p>
            </div>
            <Badge tone="slate">{transitOrders.length}</Badge>
          </div>
          {transitOrders.length ? (
            <div className="divide-y divide-line">
              {transitOrders.map((order) => {
                const rider = employees.find((employee) => employee.id === order.assignedTo)
                return (
                  <div key={order.id} className="p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/admin/orders/${order.id}`} className="text-xs font-bold text-ink hover:underline">{order.orderNumber}</Link>
                          <OrderStatusBadge status={order.status} />
                        </div>
                        <p className="mt-1 text-[11px] text-muted">{order.customerName} · {order.address.pincode}</p>
                      </div>
                      <p className="num text-xs font-bold text-ink">{formatCurrency(order.total)}</p>
                    </div>
                    <div className="mt-2 flex items-center gap-2 rounded-lg bg-cream/60 px-2.5 py-2">
                      <Bike className="h-3.5 w-3.5 text-brand-700" />
                      <p className="flex-1 text-[10px] font-semibold text-ink">{rider?.name ?? 'Unassigned'}</p>
                      {order.status === 'assigned' || !rider ? (
                        <button
                          type="button"
                          onClick={() => openAssign(order.id)}
                          className="text-[10px] font-bold text-brand-700 hover:underline"
                        >
                          {rider ? 'Change rider' : 'Assign rider'}
                        </button>
                      ) : null}
                      {rider ? (
                        <a href={`tel:${rider.phone}`} className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-700 hover:underline">
                          <Phone className="h-3 w-3" /> Call
                        </a>
                      ) : null}
                    </div>
                    <p className="mt-2 flex items-center gap-1 text-[9px] text-muted">
                      <Clock3 className="h-3 w-3" /> Last update {formatDateTime(order.updatedAt)}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState
                icon={<Bike className="h-6 w-6" />}
                title="No active deliveries"
                description="Orders appear here after you assign a rider from the packed queue."
              />
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(assigningOrder)}
        onClose={() => setAssigningOrderId(null)}
        title={
          assigningOrder
            ? `${assigningOrder.assignedTo ? 'Change rider for' : 'Assign'} ${assigningOrder.orderNumber}`
            : 'Assign a rider'
        }
        description="Only active employees marked on duty can receive a new order. You can change the rider until pickup."
        size="sm"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => assigningOrder && void handleAutoAssign(assigningOrder.id)}
              disabled={!assigningOrder || !onDuty.length}
            >
              <Sparkles className="h-4 w-4" /> Auto-assign
            </Button>
            <Button variant="secondary" onClick={() => setAssigningOrderId(null)}>Cancel</Button>
            <Button
              onClick={handleAssign}
              disabled={!chosenRider || chosenRider === assigningOrder?.assignedTo}
            >
              {assigningOrder?.assignedTo ? 'Change rider' : 'Assign rider'}
            </Button>
          </div>
        }
      >
        {assigningOrder ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-cream p-3">
              <p className="text-xs font-bold text-ink">{assigningOrder.address.contactName}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                {assigningOrder.address.line1}, {assigningOrder.address.city} — {assigningOrder.address.pincode}
              </p>
              <p className="mt-1 text-[10px] text-muted">{pluralize(assigningOrder.items.length, 'item')} · {formatCurrency(assigningOrder.total)}</p>
            </div>
            <Select
              label="On-duty rider"
              value={chosenRider}
              onChange={(event) => setChosenRider(event.target.value)}
              required
            >
              <option value="">Choose a rider</option>
              {modalRiders.map((rider) => (
                <option key={rider.id} value={rider.id}>
                  {rider.name} · {rider.vehicle}
                  {rider.id === assigningOrder.assignedTo ? ' (current)' : ''}
                  {rider.isOnDuty ? '' : ' (off duty)'}
                </option>
              ))}
            </Select>
            {!assignableRiders.length ? (
              <Notice tone="warning">
                No rider is on duty. Mark a rider on duty in Employees before assigning.
              </Notice>
            ) : null}
            <p className="text-[10px] leading-relaxed text-muted">
              The rider sees this order immediately. Change the rider any time before they confirm pickup.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
