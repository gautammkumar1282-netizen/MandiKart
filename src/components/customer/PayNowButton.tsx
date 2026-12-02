import { useState } from 'react'
import { CreditCard } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../ui/Feedback'
import { Button } from '../ui/Button'
import { openRazorpayCheckout } from '../../lib/razorpay'
import { formatCurrency } from '../../lib/utils'
import type { Order } from '../../types'

/**
 * Retry button for an order whose online payment is still pending.
 * Used on the confirmation and order-details pages so a dismissed Razorpay
 * window never strands an order.
 */
export function PayNowButton({
  order,
  size = 'md',
  className,
  label,
}: {
  order: Order
  size?: 'sm' | 'md' | 'lg'
  className?: string
  label?: string
}) {
  const { startOnlinePayment, confirmOnlinePayment, refreshWorkspace } = useData()
  const { toast } = useFeedback()
  const [busy, setBusy] = useState(false)

  async function pay() {
    setBusy(true)
    try {
      const checkout = await startOnlinePayment(order.id)
      const outcome = await openRazorpayCheckout({
        keyId: checkout.keyId,
        gatewayOrderId: checkout.gatewayOrderId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: checkout.name,
        description: checkout.description,
        prefill: checkout.prefill ?? {
          name: order.customerName,
          contact: order.customerPhone,
        },
        notes: { sabziOrderId: order.id, orderNumber: order.orderNumber },
      })

      if (outcome.status === 'success') {
        try {
          await confirmOnlinePayment({
            orderId: order.id,
            razorpayOrderId: outcome.payment.razorpay_order_id,
            razorpayPaymentId: outcome.payment.razorpay_payment_id,
            razorpaySignature: outcome.payment.razorpay_signature,
          })
          toast.success('Payment received. The store is preparing your order.')
        } catch (verifyError) {
          await refreshWorkspace().catch(() => undefined)
          toast.error(
            verifyError instanceof Error
              ? verifyError.message
              : 'The payment was made but confirmation is delayed. Refresh the order in a minute.',
          )
        }
        return
      }

      if (outcome.status === 'dismissed') {
        toast.info('Payment window closed. The order is saved and can be paid later.')
        return
      }

      toast.error(outcome.message)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message.toLowerCase().includes('already paid')) {
        await refreshWorkspace().catch(() => undefined)
        toast.success('This order is already paid.')
        return
      }
      toast.error(message || 'The online payment could not be started. Try again or pay on delivery.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button size={size} className={className} onClick={() => void pay()} loading={busy}>
      <CreditCard className="h-4 w-4" /> {label ?? `Pay now · ${formatCurrency(order.total)}`}
    </Button>
  )
}
