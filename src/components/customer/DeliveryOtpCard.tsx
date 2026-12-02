import { useCallback, useEffect, useState } from 'react'
import { Copy, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../ui/Feedback'
import { Button } from '../ui/Button'
import { Notice } from '../ui/Notice'
import type { Order } from '../../types'

/**
 * Customer-facing delivery OTP.
 *
 * The database only reveals the code once the rider taps "Start delivery", so
 * an OTP cannot be screenshot or shared before the order is actually on the
 * way. When the hardened RPCs are not deployed yet, the workspace value is
 * used as a fallback so delivery can still be completed.
 */
export function DeliveryOtpCard({ order }: { order: Order }) {
  const { getOrderOtp } = useData()
  const { toast } = useFeedback()
  const [otp, setOtp] = useState<string | null>(order.otp ?? null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const active = order.status === 'out_for_delivery'

  const load = useCallback(async () => {
    if (!active) return
    try {
      const value = await getOrderOtp(order.id)
      setOtp(value)
      setError(null)
    } catch (loadError) {
      if (order.otp) {
        setOtp(order.otp)
      } else {
        setOtp(null)
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'The delivery OTP could not be loaded. Contact the store.',
        )
      }
    }
  }, [active, getOrderOtp, order.id, order.otp])

  useEffect(() => {
    if (!active) return
    let cancelled = false
    void (async () => {
      try {
        const value = await getOrderOtp(order.id)
        if (cancelled) return
        setOtp(value)
        setError(null)
      } catch (loadError) {
        if (cancelled) return
        if (order.otp) {
          setOtp(order.otp)
        } else {
          setOtp(null)
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'The delivery OTP could not be loaded. Contact the store.',
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [active, getOrderOtp, order.id, order.otp])

  async function refresh() {
    setLoading(true)
    await load()
    setLoading(false)
  }

  async function copyOtp() {
    if (!otp) return
    try {
      await navigator.clipboard.writeText(otp)
      toast.success('Delivery OTP copied.')
    } catch {
      toast.error('Could not copy automatically. Read the digits to the rider instead.')
    }
  }

  if (order.status === 'cancelled') return null

  if (order.status === 'delivered') {
    return (
      <Notice tone="success" title="Delivered">
        This order is complete, so its handoff code has been retired.
      </Notice>
    )
  }

  if (!active) {
    return (
      <div className="rounded-xl border border-line bg-cream/70 p-4">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-brand-700" />
          <p className="text-xs font-bold text-ink">Delivery OTP locked</p>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          For your safety, the 6-digit code appears only when the rider starts delivery. It changes at
          that moment, so any older code will not work.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-brand-700" />
          <p className="text-xs font-bold text-ink">Delivery OTP</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void refresh()} loading={loading}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        Share this code with the rider only after you receive the bag. Do not share it over chat or
        phone before the handover.
      </p>
      {otp ? (
        <>
          <p className="num mt-2 text-3xl font-extrabold tracking-[0.32em] text-brand-900">{otp}</p>
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => void copyOtp()}>
            <Copy className="h-3.5 w-3.5" /> Copy code
          </Button>
        </>
      ) : error ? (
        <Notice tone="warning" className="mt-2">{error}</Notice>
      ) : (
        <p className="mt-2 text-[11px] font-semibold text-muted">Loading the code…</p>
      )}
      <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
        Five wrong attempts lock the code for 10 minutes. The store can reset it.
      </p>
    </div>
  )
}
