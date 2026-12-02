import { useState } from 'react'
import { ArrowRight, CheckCircle2, PackageCheck, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../ui/Feedback'
import { Button } from '../ui/Button'
import { Checkbox, Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { Notice } from '../ui/Notice'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency } from '../../lib/utils'
import type { Order } from '../../types'

export function DeliveryOrderActions({ order }: { order: Order }) {
  const { session } = useAuth()
  const { confirmPickup, startDelivery, completeDelivery, verifyOrderOtp } = useData()
  const { confirm, toast } = useFeedback()
  const [completeOpen, setCompleteOpen] = useState(false)
  const [otp, setOtp] = useState('')
  const [cashCollected, setCashCollected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!session) return null
  const employeeId = session.userId
  const codDue = order.paymentMethod === 'cod' ? order.total : 0

  async function handlePickup() {
    const ok = await confirm({
      title: `Confirm pickup for ${order.orderNumber}?`,
      description: 'Only confirm after the packed bag is physically with you. This starts the customer-facing pickup status.',
      confirmLabel: 'Confirm pickup',
    })
    if (!ok) return
    try {
      await confirmPickup(order.id, employeeId)
      toast.success('Pickup confirmed. Start delivery when you leave the store.')
    } catch (pickupError) {
      toast.error(pickupError instanceof Error ? pickupError.message : 'Pickup could not be confirmed.')
    }
  }

  async function handleStart() {
    const ok = await confirm({
      title: `Start delivery for ${order.orderNumber}?`,
      description: 'The customer will see that the order is on the way and a fresh OTP will be generated. Only use this when you are actually leaving.',
      confirmLabel: 'Start delivery',
    })
    if (!ok) return
    try {
      await startDelivery(order.id, employeeId)
      toast.success('Delivery started. A fresh customer OTP is now active.')
    } catch (startError) {
      toast.error(startError instanceof Error ? startError.message : 'Delivery could not be started.')
    }
  }

  function openComplete() {
    setOtp('')
    setCashCollected(false)
    setError(null)
    setCompleteOpen(true)
  }

  async function handleComplete() {
    const code = otp.trim()
    if (code.length !== 6) {
      setError('Enter the 6-digit OTP shown in the customer’s app.')
      return
    }
    if (order.paymentMethod === 'cod' && !cashCollected) {
      setError('Confirm that you collected the cash before completing this order.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      // Verify first so a wrong code is rate-limited and reported clearly.
      // If the hardened RPCs are not deployed yet, completeDelivery still
      // performs the legacy single-step check.
      try {
        const verification = await verifyOrderOtp(order.id, code)
        if (!verification.ok) {
          setError(verification.message ?? 'The OTP does not match. Ask the customer again.')
          return
        }
      } catch (verifyError) {
        const message =
          verifyError instanceof Error ? verifyError.message.toLowerCase() : ''
        const missingRpc =
          message.includes('could not find the function') ||
          message.includes('function') ||
          message.includes('schema cache')
        if (!missingRpc) throw verifyError
        // Legacy database: let delivery_complete validate the code itself.
      }

      await completeDelivery(order.id, employeeId, code, cashCollected)
      setCompleteOpen(false)
      toast.success('Delivery completed and OTP verified.')
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : 'Delivery could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }

  if (order.status === 'assigned') {
    return (
      <Button size="sm" className="w-full" onClick={() => void handlePickup()}>
        <PackageCheck className="h-4 w-4" /> Confirm pickup
      </Button>
    )
  }

  if (order.status === 'picked_up') {
    return (
      <Button size="sm" className="w-full" onClick={() => void handleStart()}>
        <ArrowRight className="h-4 w-4" /> Start delivery
      </Button>
    )
  }

  if (order.status === 'out_for_delivery') {
    return (
      <>
        <Button size="sm" className="w-full" onClick={openComplete}>
          <CheckCircle2 className="h-4 w-4" /> Complete with OTP
        </Button>
        <Modal
          open={completeOpen}
          onClose={() => setCompleteOpen(false)}
          title="Complete this delivery"
          description="Ask the customer for the 6-digit OTP. Do not complete the order before handing over the bag."
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCompleteOpen(false)}>Not yet</Button>
              <Button
                onClick={() => void handleComplete()}
                loading={submitting}
                disabled={otp.trim().length !== 6 || (order.paymentMethod === 'cod' && !cashCollected)}
              >
                Complete delivery
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl bg-cream p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Order</p>
              <p className="mt-0.5 text-sm font-bold text-ink">{order.orderNumber} · {order.customerName}</p>
              <p className="mt-1 text-[11px] text-muted">
                {formatCurrency(order.total)} · {paymentMethodLabel(order.paymentMethod)}
              </p>
            </div>
            <Input
              label="Customer OTP"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6-digit code"
              value={otp}
              onChange={(event) => { setOtp(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(null) }}
              className="text-center text-lg font-bold tracking-[0.35em]"
              autoFocus
              required
            />
            {order.paymentMethod === 'cod' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <Checkbox
                  label={`Cash collected · ${formatCurrency(codDue)}`}
                  description="Confirm you have counted and collected the full cash amount."
                  checked={cashCollected}
                  onChange={(event) => { setCashCollected(event.target.checked); setError(null) }}
                />
              </div>
            ) : order.paymentStatus === 'paid' ? (
              <Notice tone="success" title="Already paid online">
                This order was paid online. Do not collect cash or ask for a UPI transfer.
              </Notice>
            ) : (
              <Notice tone="info" title={paymentMethodLabel(order.paymentMethod)}>
                This payment is still marked pending. Do not collect cash; ask the customer to contact
                the store if they believe they have paid.
              </Notice>
            )}
            {error ? <Notice tone="warning" title="Cannot complete">{error}</Notice> : null}
            <p className="flex items-start gap-2 text-[10px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              The OTP is checked against this order. Five wrong attempts lock it for 10 minutes.
            </p>
          </div>
        </Modal>
      </>
    )
  }

  return <p className="rounded-lg bg-cream p-2.5 text-center text-[10px] font-semibold text-muted">No rider action available</p>
}
