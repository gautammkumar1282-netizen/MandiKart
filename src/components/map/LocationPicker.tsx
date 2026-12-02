import { useMemo, useRef, useState } from 'react'
import { Crosshair, Loader2, MapPin, Search } from 'lucide-react'
import { Button } from '../ui/Button'
import { Notice } from '../ui/Notice'
import { LeafletMap, type MapMarker } from './LeafletMap'
import {
  DEFAULT_MAP_CENTER,
  hasValidCoordinates,
  safeReverseGeocode,
  searchPlaces,
  type GeoPoint,
  type GeocodePlace,
} from '../../lib/geo'

export function LocationPicker({
  value,
  onChange,
  fallbackCenter,
  label = 'Pin the exact delivery spot',
  height = 230,
}: {
  value?: { latitude?: number; longitude?: number }
  onChange: (
    point: GeoPoint | null,
    place?: GeocodePlace | null,
    source?: 'search' | 'drag' | 'locate',
  ) => void
  fallbackCenter?: GeoPoint
  label?: string
  height?: number
}) {
  const pinned = hasValidCoordinates(value)
    ? { latitude: value.latitude, longitude: value.longitude }
    : null
  const fallback = fallbackCenter ?? DEFAULT_MAP_CENTER
  const center = pinned ?? fallback
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeocodePlace[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const requestRef = useRef(0)

  async function applyPoint(
    point: GeoPoint,
    place?: GeocodePlace | null,
    source?: 'search' | 'drag' | 'locate',
  ) {
    const request = requestRef.current + 1
    requestRef.current = request
    onChange(point, place ?? null, source)
    setMessage(null)
    if (place) return
    setResolving(true)
    try {
      const resolved = await safeReverseGeocode(point)
      if (requestRef.current === request && resolved) {
        onChange(point, resolved, source)
      }
    } finally {
      if (requestRef.current === request) setResolving(false)
    }
  }

  async function handleSearch() {
    if (query.trim().length < 3) {
      setMessage('Enter at least 3 characters to search.')
      return
    }
    setSearching(true)
    setMessage(null)
    try {
      const found = await searchPlaces(query, { near: center, limit: 6 })
      setResults(found)
      if (!found.length) setMessage('No match found. Drag the pin to your building instead.')
    } catch {
      setMessage('Address search is unavailable. Drag the pin to your exact spot instead.')
    } finally {
      setSearching(false)
    }
  }

  function handleLocate() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMessage('This device cannot share its location. Search or drag the pin instead.')
      return
    }
    setLocating(true)
    setMessage(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        void applyPoint(
          {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          null,
          'locate',
        )
      },
      () => {
        setLocating(false)
        setMessage('Location permission was denied. Search or drag the pin instead.')
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    )
  }

  function choose(place: GeocodePlace) {
    setQuery(place.label)
    setResults([])
    void applyPoint({ latitude: place.latitude, longitude: place.longitude }, place, 'search')
  }

  const markers: MapMarker[] = useMemo(
    () =>
      pinned
        ? [
            {
              ...pinned,
              id: 'picker',
              label: 'Delivery spot',
              tone: 'brand',
              draggable: true,
              onMove: (point) => void applyPoint(point, null, 'drag'),
            },
          ]
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pinned?.latitude, pinned?.longitude],
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="location-search" className="block text-xs font-semibold text-ink">
            {label}
          </label>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="location-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void handleSearch()
                }
              }}
              placeholder="Search building, street or landmark"
              className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleSearch()}
            loading={searching}
          >
            <Search className="h-4 w-4" /> Search
          </Button>
          <Button type="button" variant="secondary" onClick={handleLocate} loading={locating}>
            <Crosshair className="h-4 w-4" /> My spot
          </Button>
        </div>
      </div>

      {results.length ? (
        <ul className="overflow-hidden rounded-xl border border-line bg-white shadow-soft">
          {results.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => choose(place)}
                className="flex w-full items-start gap-2 border-b border-line px-3 py-2.5 text-left text-xs last:border-b-0 hover:bg-cream"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
                <span className="min-w-0 text-muted">{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="relative">
        <LeafletMap
          center={center}
          zoom={pinned ? 17 : 14}
          markers={markers}
          onMapClick={(point) => void applyPoint(point, null, 'drag')}
          height={height}
          ariaLabel="Delivery location map"
        />
        {resolving ? (
          <span className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-semibold text-muted shadow">
            <Loader2 className="h-3 w-3 animate-spin" /> Locating address
          </span>
        ) : null}
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        {pinned
          ? 'Drag the pin to fine-tune. The rider uses these coordinates for the live map.'
          : 'Tap the map, use your current spot, or search. You can still type the address without a pin.'}
      </p>

      {message ? <Notice tone="warning">{message}</Notice> : null}
    </div>
  )
}
