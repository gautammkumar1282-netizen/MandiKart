import { useState, type FormEvent } from 'react'
import { MapPin } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { isServiceable } from '../../lib/business'
import { addressPartsFromPlace, type GeoPoint, type GeocodePlace } from '../../lib/geo'
import { isValidPhone } from '../../lib/validation'
import { normalizePincode, normalizePhone } from '../../lib/utils'
import type { Address, AddressInput } from '../../types'
import { Button } from '../ui/Button'
import { Checkbox, Input } from '../ui/Input'
import { Notice } from '../ui/Notice'
import { LocationPicker } from '../map/LocationPicker'
import { Card } from '../ui/Card'

const emptyAddress: AddressInput = {
  label: 'Home',
  contactName: '',
  phone: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  pincode: '',
  isDefault: false,
}

export function AddressForm({
  initial,
  submitLabel = 'Save address',
  onSubmit,
  onCancel,
}: {
  initial?: Address
  submitLabel?: string
  onSubmit: (input: AddressInput) => void | Promise<void>
  onCancel?: () => void
}) {
  const { settings } = useData()
  const [form, setForm] = useState<AddressInput>(
    initial
      ? {
          label: initial.label,
          contactName: initial.contactName,
          phone: initial.phone,
          line1: initial.line1,
          line2: initial.line2 ?? '',
          landmark: initial.landmark ?? '',
          city: initial.city,
          pincode: initial.pincode,
          latitude: initial.latitude,
          longitude: initial.longitude,
          isDefault: initial.isDefault,
        }
      : { ...emptyAddress, city: settings.city },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const serviceable = form.pincode.length === 6 ? isServiceable(form.pincode, settings) : null

  function update<K extends keyof AddressInput>(key: K, value: AddressInput[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function handleLocationChange(
    point: GeoPoint | null,
    place?: GeocodePlace | null,
    source?: 'search' | 'drag' | 'locate',
  ) {
    setForm((current) => {
      if (!point) {
        return { ...current, latitude: undefined, longitude: undefined }
      }
      const parts = place ? addressPartsFromPlace(place) : {}
      const replace = source === 'search' || source === 'locate'
      const pick = (currentValue: string | undefined, incoming: string | undefined) => {
        const typed = currentValue?.trim() ?? ''
        if (incoming && (replace || !typed)) return incoming
        return currentValue
      }
      return {
        ...current,
        latitude: point.latitude,
        longitude: point.longitude,
        line1: pick(current.line1, parts.line1) ?? '',
        line2: pick(current.line2, parts.line2),
        city: pick(current.city, parts.city) ?? '',
        pincode: pick(current.pincode, parts.pincode) ?? '',
      }
    })
    setErrors((current) => {
      const next = { ...current }
      delete next.line1
      delete next.city
      delete next.pincode
      return next
    })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!form.label.trim()) nextErrors.label = 'Add a short label.'
    if (!form.contactName.trim()) nextErrors.contactName = 'Enter the recipient name.'
    if (!isValidPhone(form.phone)) nextErrors.phone = 'Enter a valid 10-digit mobile number.'
    if (!form.line1.trim()) nextErrors.line1 = 'Enter the house or building details.'
    if (!form.city.trim()) nextErrors.city = 'Enter the city.'
    if (!/^\d{6}$/.test(form.pincode)) nextErrors.pincode = 'Enter a valid 6-digit pincode.'
    if (form.pincode.length === 6 && !isServiceable(form.pincode, settings)) {
      nextErrors.pincode = 'This pincode is outside our delivery area.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    try {
      await onSubmit({
        ...form,
        phone: normalizePhone(form.phone),
        pincode: normalizePincode(form.pincode),
        line2: form.line2?.trim() || undefined,
        landmark: form.landmark?.trim() || undefined,
      })
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'The address could not be saved.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Label"
          value={form.label}
          onChange={(event) => update('label', event.target.value)}
          placeholder="Home, Work, Parents"
          error={errors.label}
          required
        />
        <Input
          label="Recipient name"
          value={form.contactName}
          onChange={(event) => update('contactName', event.target.value)}
          placeholder="Who will receive the order?"
          error={errors.contactName}
          required
        />
      </div>
      <Input
        label="Mobile number"
        type="tel"
        inputMode="numeric"
        value={form.phone}
        onChange={(event) => update('phone', normalizePhone(event.target.value))}
        placeholder="10-digit mobile number"
        error={errors.phone}
        required
      />
      <Input
        label="Flat / house / building"
        value={form.line1}
        onChange={(event) => update('line1', event.target.value)}
        placeholder="Flat 502, Shanti Residency"
        error={errors.line1}
        leading={<MapPin className="h-4 w-4" />}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Area / street (optional)"
          value={form.line2 ?? ''}
          onChange={(event) => update('line2', event.target.value)}
          placeholder="Sector 5, Rajnagar Extension"
        />
        <Input
          label="Landmark (optional)"
          value={form.landmark ?? ''}
          onChange={(event) => update('landmark', event.target.value)}
          placeholder="Near the garden"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="City"
          value={form.city}
          onChange={(event) => update('city', event.target.value)}
          error={errors.city}
          required
        />
        <Input
          label="Pincode"
          inputMode="numeric"
          value={form.pincode}
          onChange={(event) => update('pincode', normalizePincode(event.target.value))}
          placeholder="201017"
          error={errors.pincode}
          required
        />
      </div>

      <Card className="border-dashed p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <MapPin className="h-3.5 w-3.5 text-brand-700" /> Exact map location
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              Optional, but it helps the rider find you and powers live tracking.
            </p>
          </div>
          {form.latitude !== undefined && form.longitude !== undefined ? (
            <span className="rounded-full bg-brand-50 px-2 py-1 text-[10px] font-bold text-brand-800 ring-1 ring-inset ring-brand-200">
              Pinned
            </span>
          ) : null}
        </div>
        <LocationPicker
          value={{ latitude: form.latitude, longitude: form.longitude }}
          onChange={handleLocationChange}
          fallbackCenter={
            settings.latitude !== undefined && settings.longitude !== undefined
              ? { latitude: settings.latitude, longitude: settings.longitude }
              : undefined
          }
        />
      </Card>

      {serviceable === true ? (
        <Notice tone="success">We deliver to this pincode.</Notice>
      ) : serviceable === false ? (
        <Notice tone="warning" title="Outside our delivery area">
          We deliver in these pincodes: {settings.serviceablePincodes.join(', ')}.
        </Notice>
      ) : null}

      <Checkbox
        label="Make this my default address"
        checked={form.isDefault}
        onChange={(event) => update('isDefault', event.target.checked)}
        description="The default address is selected automatically at checkout."
      />
      {errors.form ? (
        <p className="text-xs font-semibold text-tomato" role="alert">{errors.form}</p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={submitting}>{submitLabel}</Button>
      </div>
    </form>
  )
}
