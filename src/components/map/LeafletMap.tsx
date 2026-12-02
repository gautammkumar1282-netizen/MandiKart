import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { cn } from '../../lib/utils'
import {
  DEFAULT_MAP_CENTER,
  OSM_ATTRIBUTION,
  hasValidCoordinates,
  mapTileUrl,
  type GeoPoint,
} from '../../lib/geo'

export type MarkerTone = 'brand' | 'amber' | 'blue' | 'slate'

export interface MapMarker extends GeoPoint {
  id: string
  label?: string
  tone?: MarkerTone
  draggable?: boolean
  onMove?: (point: GeoPoint) => void
}

const TONE_COLORS: Record<MarkerTone, string> = {
  brand: '#1d6b3c',
  amber: '#d97706',
  blue: '#0284c7',
  slate: '#475569',
}

function markerIcon(marker: MapMarker): L.DivIcon {
  const color = TONE_COLORS[marker.tone ?? 'brand']
  return L.divIcon({
    className: 'sabzi-map-pin',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 4px 10px rgba(15,23,42,.35)"><span style="width:7px;height:7px;border-radius:9999px;background:#fff"></span></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  })
}

export function LeafletMap({
  center,
  zoom = 15,
  markers = [],
  fitMarkers = false,
  interactive = true,
  onMapClick,
  height = 240,
  className,
  ariaLabel = 'Map',
}: {
  center?: GeoPoint
  zoom?: number
  markers?: MapMarker[]
  fitMarkers?: boolean
  interactive?: boolean
  onMapClick?: (point: GeoPoint) => void
  height?: number | string
  className?: string
  ariaLabel?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerLayerRef = useRef<L.LayerGroup | null>(null)
  const clickRef = useRef(onMapClick)

  useEffect(() => {
    clickRef.current = onMapClick
  }, [onMapClick])

  const safeCenter = hasValidCoordinates(center) ? center : DEFAULT_MAP_CENTER
  const centerKey = `${safeCenter.latitude.toFixed(5)}:${safeCenter.longitude.toFixed(5)}`

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const map = L.map(container, {
      center: [safeCenter.latitude, safeCenter.longitude],
      zoom,
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: false,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      touchZoom: interactive,
      attributionControl: true,
    })
    mapRef.current = map
    markerLayerRef.current = L.layerGroup().addTo(map)

    L.tileLayer(mapTileUrl(), {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
      detectRetina: true,
    }).addTo(map)

    map.on('click', (event: L.LeafletMouseEvent) => {
      clickRef.current?.({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      })
    })

    const resize = () => map.invalidateSize()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(container)
    window.addEventListener('resize', resize)
    window.setTimeout(resize, 120)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', resize)
      map.remove()
      mapRef.current = null
      markerLayerRef.current = null
    }
    // The map is created once; later props are applied in the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setView([safeCenter.latitude, safeCenter.longitude], zoom, { animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerKey, zoom])

  useEffect(() => {
    const map = mapRef.current
    const layer = markerLayerRef.current
    if (!map || !layer) return
    layer.clearLayers()

    for (const marker of markers) {
      if (!hasValidCoordinates(marker)) continue
      const handle = L.marker([marker.latitude, marker.longitude], {
        icon: markerIcon(marker),
        draggable: Boolean(marker.draggable),
        keyboard: false,
        title: marker.label,
      })
      if (marker.label) {
        handle.bindTooltip(marker.label, { direction: 'top', offset: [0, -12] })
      }
      if (marker.draggable && marker.onMove) {
        const onMove = marker.onMove
        handle.on('dragend', () => {
          const position = handle.getLatLng()
          onMove({ latitude: position.lat, longitude: position.lng })
        })
      }
      handle.addTo(layer)
    }

    if (fitMarkers && markers.length > 1) {
      const bounds = L.latLngBounds(
        markers
          .filter((marker) => hasValidCoordinates(marker))
          .map((marker) => [marker.latitude, marker.longitude] as [number, number]),
      )
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.25), { maxZoom: 16, animate: true })
      }
    }
  }, [markers, fitMarkers])

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={ariaLabel}
      className={cn(
        'z-0 w-full overflow-hidden rounded-xl border border-line bg-cream',
        className,
      )}
      style={{ height }}
    />
  )
}
