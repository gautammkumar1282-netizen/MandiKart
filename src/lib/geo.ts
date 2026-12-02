/**
 * Map helpers. Tiles come from OpenStreetMap and search/reverse-geocoding
 * from Photon (both keyless). Every helper degrades gracefully so checkout
 * still works with a typed address when the network or geolocation is
 * unavailable.
 */

export interface GeoPoint {
  latitude: number
  longitude: number
}

export interface GeocodePlace extends GeoPoint {
  id: string
  label: string
  houseNumber?: string
  street?: string
  locality?: string
  city?: string
  state?: string
  postcode?: string
}

export interface AddressParts {
  line1?: string
  line2?: string
  city?: string
  pincode?: string
}

export const DEFAULT_MAP_CENTER: GeoPoint = { latitude: 28.6692, longitude: 77.4538 }

export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export function mapTileUrl(): string {
  return (
    import.meta.env.VITE_MAP_TILE_URL?.trim() ||
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
  )
}

export function hasValidCoordinates(
  point: Partial<GeoPoint> | null | undefined,
): point is GeoPoint {
  return Boolean(
    point &&
      typeof point.latitude === 'number' &&
      Number.isFinite(point.latitude) &&
      Math.abs(point.latitude) <= 90 &&
      typeof point.longitude === 'number' &&
      Number.isFinite(point.longitude) &&
      Math.abs(point.longitude) <= 180,
  )
}

/** Haversine distance in kilometres. */
export function distanceKm(from: GeoPoint, to: GeoPoint): number {
  const radius = 6371
  const toRadians = (value: number) => (value * Math.PI) / 180
  const dLat = toRadians(to.latitude - from.latitude)
  const dLon = toRadians(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatCoordinates(point: GeoPoint): string {
  return `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`
}

export function googleMapsUrl(point: GeoPoint, label?: string): string {
  const query = encodeURIComponent(
    label ? `${label} ${formatCoordinates(point)}` : formatCoordinates(point),
  )
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    osm_id?: number | string
    osm_type?: string
    name?: string
    housenumber?: string
    street?: string
    locality?: string
    district?: string
    city?: string
    town?: string
    village?: string
    county?: string
    state?: string
    postcode?: string
    country?: string
  }
}

function featureToPlace(feature: PhotonFeature, index: number): GeocodePlace | null {
  const coordinates = feature.geometry?.coordinates
  if (!coordinates || coordinates.length < 2) return null
  const [longitude, latitude] = coordinates
  if (!hasValidCoordinates({ latitude, longitude })) return null
  const properties = feature.properties ?? {}
  const streetLine = [properties.housenumber, properties.street]
    .filter(Boolean)
    .join(' ')
  const locality = properties.locality || properties.district || properties.county
  const city = properties.city || properties.town || properties.village
  const label = [
    properties.name && properties.name !== streetLine ? properties.name : '',
    streetLine,
    locality && locality !== city ? locality : '',
    city,
    properties.state,
    properties.postcode,
  ]
    .filter(Boolean)
    .join(', ')
  return {
    id: `${properties.osm_type ?? 'osm'}-${properties.osm_id ?? index}-${latitude}-${longitude}`,
    label: label || formatCoordinates({ latitude, longitude }),
    latitude,
    longitude,
    houseNumber: properties.housenumber,
    street: properties.street || properties.name,
    locality: properties.locality || properties.district,
    city,
    state: properties.state,
    postcode: properties.postcode,
  }
}

async function fetchPhoton(url: string, signal?: AbortSignal): Promise<GeocodePlace[]> {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('Address search is unavailable right now.')
  const payload = (await response.json()) as { features?: PhotonFeature[] }
  return (payload.features ?? [])
    .map((feature, index) => featureToPlace(feature, index))
    .filter((place): place is GeocodePlace => Boolean(place))
}

export async function searchPlaces(
  query: string,
  options?: { signal?: AbortSignal; limit?: number; near?: GeoPoint },
): Promise<GeocodePlace[]> {
  const trimmed = query.trim()
  if (trimmed.length < 3) return []
  const params = new URLSearchParams({
    q: trimmed,
    limit: String(options?.limit ?? 6),
    lang: 'en',
  })
  if (options?.near) {
    params.set('lat', String(options.near.latitude))
    params.set('lon', String(options.near.longitude))
  }
  return fetchPhoton(`https://photon.komoot.io/api/?${params.toString()}`, options?.signal)
}

export async function reverseGeocode(
  point: GeoPoint,
  options?: { signal?: AbortSignal },
): Promise<GeocodePlace | null> {
  const params = new URLSearchParams({
    lat: String(point.latitude),
    lon: String(point.longitude),
    lang: 'en',
    limit: '1',
  })
  const places = await fetchPhoton(
    `https://photon.komoot.io/reverse?${params.toString()}`,
    options?.signal,
  )
  return places[0] ?? null
}

/** Maps a Photon result onto the address form fields. */
export function addressPartsFromPlace(place: GeocodePlace): AddressParts {
  const line1 = [place.houseNumber, place.street].filter(Boolean).join(' ')
  return {
    line1: line1 || place.label.split(',')[0]?.trim() || undefined,
    line2: place.locality,
    city: place.city || place.locality,
    pincode: place.postcode,
  }
}

/** Best-effort reverse geocode that never throws for the caller. */
export async function safeReverseGeocode(point: GeoPoint): Promise<GeocodePlace | null> {
  try {
    return await reverseGeocode(point)
  } catch {
    return null
  }
}
