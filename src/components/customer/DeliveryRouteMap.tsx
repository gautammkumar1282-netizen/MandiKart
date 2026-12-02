import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, MapPin, Navigation } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { Card } from '../ui/Card'
import { Notice } from '../ui/Notice'
import { LeafletMap, type MapMarker } from '../map/LeafletMap'
import {
  distanceKm,
  googleMapsUrl,
  hasValidCoordinates,
  type GeoPoint,
} from '../../lib/geo'
import type { Order } from '../../types'

function textAddress(order: Order): string {
  return [
    order.address.line1,
    order.address.line2,
    order.address.landmark,
    order.address.city,
    order.address.pincode,
  ]
    .filter(Boolean)
    .join(', ')
}

export function DeliveryRouteMap({
  order,
  live = false,
  height = 260,
  title = 'Live delivery map',
}: {
  order: Order
  live?: boolean
  height?: number
  title?: string
}) {
  const { settings, fetchRiderLocation } = useData()
  const staticRider: GeoPoint | null = hasValidCoordinates(order.riderLocation ?? null)
    ? order.riderLocation ?? null
    : null
  const [liveRider, setLiveRider] = useState<{ orderId: string; point: GeoPoint } | null>(null)
  const rider = liveRider?.orderId === order.id ? liveRider.point : staticRider

  const store: GeoPoint | null =
    settings.latitude !== undefined && settings.longitude !== undefined
      ? { latitude: settings.latitude, longitude: settings.longitude }
      : null
  const destination: GeoPoint | null = hasValidCoordinates(order.address)
    ? { latitude: order.address.latitude, longitude: order.address.longitude }
    : null

  useEffect(() => {
    if (!live || order.status !== 'out_for_delivery') return
    let cancelled = false

    async function poll() {
      const location = await fetchRiderLocation(order.id)
      if (!cancelled && location) {
        setLiveRider({
          orderId: order.id,
          point: { latitude: location.latitude, longitude: location.longitude },
        })
      }
    }

    void poll()
    const interval = window.setInterval(() => void poll(), 20000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [live, order.id, order.status, fetchRiderLocation])

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = []
    if (store) {
      list.push({
        ...store,
        id: 'store',
        label: settings.storeName,
        tone: 'brand',
      })
    }
    if (destination) {
      list.push({
        ...destination,
        id: 'destination',
        label: 'Delivery address',
        tone: 'amber',
      })
    }
    if (rider) {
      list.push({
        ...rider,
        id: 'rider',
        label: 'Delivery partner',
        tone: 'blue',
      })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    store?.latitude,
    store?.longitude,
    settings.storeName,
    destination?.latitude,
    destination?.longitude,
    rider?.latitude,
    rider?.longitude,
  ])

  const away =
    rider && destination && distanceKm(rider, destination) <= 50
      ? distanceKm(rider, destination)
      : null
  const center = destination ?? rider ?? store ?? undefined

  return (
    <Card className="min-w-0 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Navigation className="h-4 w-4 text-brand-700" /> {title}
        </h2>
        {away !== null ? (
          <span className="rounded-full bg-sky-50 px-2 py-1 text-[10px] font-bold text-sky-800 ring-1 ring-inset ring-sky-200">
            Rider {away < 1 ? `${Math.round(away * 1000)} m` : `${away.toFixed(1)} km`} away
          </span>
        ) : order.status === 'out_for_delivery' ? (
          <span className="rounded-full bg-cream px-2 py-1 text-[10px] font-semibold text-muted">
            Waiting for rider location
          </span>
        ) : null}
      </div>

      {markers.length ? (
        <div className="mt-3">
          <LeafletMap
            center={center}
            zoom={14}
            markers={markers}
            fitMarkers
            height={height}
            interactive
            ariaLabel={`Map for order ${order.orderNumber}`}
          />
        </div>
      ) : (
        <Notice tone="info" className="mt-3">
          This order has no saved map coordinates. Use the address below to navigate.
        </Notice>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
          {textAddress(order)}
        </p>
        {destination ? (
          <a
            href={googleMapsUrl(destination, order.address.label)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline"
          >
            Open in Maps <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(textAddress(order))}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline"
          >
            Open address <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {!live ? null : (
        <p className="mt-2 text-[10px] leading-relaxed text-muted">
          The rider app shares its position while the order is out for delivery. Updates arrive every
          few seconds.
        </p>
      )}
    </Card>
  )
}
