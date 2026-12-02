import { useEffect, useRef, useState } from 'react'
import { MapPin, MapPinOff, Navigation } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../ui/Feedback'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Notice } from '../ui/Notice'
import type { Order } from '../../types'

const MIN_INTERVAL_MS = 15000

/**
 * Shares the rider's GPS position with the customer while the order is out for
 * delivery. Positions are throttled to one update every 15 seconds and the
 * browser watch is always cleared on unmount.
 */
export function LiveLocationShare({ order }: { order: Order }) {
  const { shareDeliveryLocation } = useData()
  const { toast } = useFeedback()
  const [sharing, setSharing] = useState(false)
  const [lastSentAt, setLastSentAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const watchRef = useRef<number | null>(null)
  const lastSentRef = useRef(0)

  useEffect(() => {
    return () => {
      if (watchRef.current !== null) {
        navigator.geolocation.clearWatch(watchRef.current)
        watchRef.current = null
      }
    }
  }, [])

  function stopWatch() {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current)
      watchRef.current = null
    }
    setSharing(false)
  }

  function startWatch() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('This device cannot share GPS. Ask the customer to use the address text.')
      return
    }
    setError(null)
    setSharing(true)
    toast.info('Location sharing started. Keep this page open during the delivery.')
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now()
        if (now - lastSentRef.current < MIN_INTERVAL_MS) return
        lastSentRef.current = now
        const { latitude, longitude, accuracy } = position.coords
        void shareDeliveryLocation(order.id, latitude, longitude, accuracy)
          .then(() => setLastSentAt(new Date()))
          .catch((shareError) => {
            setError(
              shareError instanceof Error
                ? shareError.message
                : 'Your location could not be shared.',
            )
          })
      },
      () => {
        setError('Location permission was denied. Enable it in the browser to share your live position.')
        stopWatch()
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    )
  }

  if (order.status !== 'out_for_delivery') return null

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Navigation className="h-4 w-4 text-brand-700" /> Live location
        </h2>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${
            sharing ? 'bg-brand-50 text-brand-800' : 'bg-cream text-muted'
          }`}
        >
          {sharing ? <MapPin className="h-3 w-3" /> : <MapPinOff className="h-3 w-3" />}
          {sharing ? 'Sharing' : 'Off'}
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        Shares your position with the customer so they can see you approaching. Only works after you
        tapped “Start delivery”. Positions update at most every 15 seconds.
      </p>
      {lastSentAt ? (
        <p className="mt-1.5 text-[10px] font-semibold text-brand-800">
          Last update sent at {lastSentAt.toLocaleTimeString()}.
        </p>
      ) : null}
      {error ? <Notice tone="warning" className="mt-2">{error}</Notice> : null}
      <Button
        type="button"
        size="sm"
        variant={sharing ? 'secondary' : 'primary'}
        className="mt-3 w-full"
        onClick={sharing ? stopWatch : startWatch}
      >
        {sharing ? (
          <><MapPinOff className="h-4 w-4" /> Stop sharing location</>
        ) : (
          <><MapPin className="h-4 w-4" /> Share my live location</>
        )}
      </Button>
    </Card>
  )
}
