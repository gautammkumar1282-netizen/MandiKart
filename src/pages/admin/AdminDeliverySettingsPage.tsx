import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CircleCheck,
  CreditCard,
  IndianRupee,
  MapPin,
  Save,
  Store,
  Truck,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { LocationPicker } from '../../components/map/LocationPicker'
import { isRazorpayConfigured } from '../../lib/razorpay'
import { DEFAULT_MAP_CENTER, formatCoordinates, type GeoPoint } from '../../lib/geo'
import { isValidPincode } from '../../lib/validation'
import { formatCurrency } from '../../lib/utils'

export function AdminDeliverySettingsPage() {
  usePageTitle('Delivery settings')
  const { settings, saveSettings, products, addresses } = useData()
  const { toast } = useFeedback()
  const [form, setForm] = useState({
    deliveryFee: String(settings.deliveryFee),
    freeDeliveryThreshold: String(settings.freeDeliveryThreshold),
    deliveryRadiusKm: String(settings.deliveryRadiusKm),
    deliveryEstimate: settings.deliveryEstimate,
    pincodes: settings.serviceablePincodes.join(', '),
    latitude: settings.latitude,
    longitude: settings.longitude,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: '' }))
    setFormError(null)
  }

  const parsedPincodes = [...new Set(
    form.pincodes
      .split(/[\s,;]+/)
      .map((value) => value.trim())
      .filter(Boolean),
  )]
  const invalidPincodes = parsedPincodes.filter((pincode) => !isValidPincode(pincode))

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!form.deliveryFee || Number(form.deliveryFee) < 0) nextErrors.deliveryFee = 'Delivery fee cannot be negative.'
    if (!form.freeDeliveryThreshold || Number(form.freeDeliveryThreshold) <= 0) nextErrors.freeDeliveryThreshold = 'Free-delivery threshold must be greater than zero.'
    if (!form.deliveryRadiusKm || Number(form.deliveryRadiusKm) <= 0) nextErrors.deliveryRadiusKm = 'Delivery radius must be greater than zero.'
    if (!form.deliveryEstimate.trim()) nextErrors.deliveryEstimate = 'Add an expected delivery time.'
    if (!parsedPincodes.length) nextErrors.pincodes = 'Add at least one serviceable pincode.'
    if (invalidPincodes.length) nextErrors.pincodes = `These pincodes are invalid: ${invalidPincodes.join(', ')}.`
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      setFormError('Check the highlighted fields before saving.')
      return
    }
    setSaving(true)
    try {
      await saveSettings({
        deliveryFee: Number(form.deliveryFee),
        freeDeliveryThreshold: Number(form.freeDeliveryThreshold),
        deliveryRadiusKm: Number(form.deliveryRadiusKm),
        deliveryEstimate: form.deliveryEstimate.trim(),
        serviceablePincodes: parsedPincodes,
        latitude: form.latitude,
        longitude: form.longitude,
      })
      toast.success('Delivery and checkout settings saved.')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const fee = Number(form.deliveryFee) || 0
  const threshold = Number(form.freeDeliveryThreshold) || 0
  const serviceableAddresses = addresses.filter((address) => parsedPincodes.includes(address.pincode)).length

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Delivery & checkout"
        description="Control the delivery fee, free-delivery threshold and serviceable pincodes."
        actions={<Link to="/admin/settings/store"><Button variant="secondary"><ArrowLeft className="h-4 w-4" /> Store profile</Button></Link>}
      />

      <div className="mb-4 flex gap-1 rounded-xl bg-cream p-1 sm:max-w-md">
        <Link to="/admin/settings/store" className="flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold text-muted hover:text-ink">
          Store profile
        </Link>
        <Link to="/admin/settings/delivery" className="flex-1 rounded-lg bg-white px-3 py-2 text-center text-xs font-bold text-ink shadow-sm">
          Delivery & checkout
        </Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px] xl:items-start">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Truck className="h-4 w-4 text-brand-700" /> Delivery charges</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Input label="Delivery fee (₹)" type="number" min="0" step="1" value={form.deliveryFee} onChange={(event) => update('deliveryFee', event.target.value)} error={errors.deliveryFee} leading={<IndianRupee className="h-4 w-4" />} required />
              <Input label="Free above (₹)" type="number" min="1" step="1" value={form.freeDeliveryThreshold} onChange={(event) => update('freeDeliveryThreshold', event.target.value)} error={errors.freeDeliveryThreshold} leading={<IndianRupee className="h-4 w-4" />} required />
              <Input label="Radius (km)" type="number" min="0.5" step="0.5" value={form.deliveryRadiusKm} onChange={(event) => update('deliveryRadiusKm', event.target.value)} error={errors.deliveryRadiusKm} leading={<MapPin className="h-4 w-4" />} required />
              <Input label="Delivery estimate" value={form.deliveryEstimate} onChange={(event) => update('deliveryEstimate', event.target.value)} error={errors.deliveryEstimate} placeholder="e.g. 30–45 minutes" className="sm:col-span-3" required />
            </div>
            <Notice tone="info" className="mt-4">
              A {formatCurrency(Math.max(0, threshold - 1))} order pays {formatCurrency(fee)} delivery. An
              order of {formatCurrency(threshold)} or more is free. These values are applied at checkout.
            </Notice>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><MapPin className="h-4 w-4 text-brand-700" /> Serviceable pincodes</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Checkout and saved addresses reject pincodes outside this list. Pincode membership is
              the serviceability rule; distance is shown as a guide only.
            </p>
            <div className="mt-3">
              <Textarea
                label="Pincodes"
                value={form.pincodes}
                onChange={(event) => update('pincodes', event.target.value)}
                error={errors.pincodes}
                hint="Separate with commas, spaces or new lines. Each must be 6 digits."
                rows={3}
                required
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {parsedPincodes.map((pincode) => (
                <span
                  key={pincode}
                  className={`num rounded-full px-2 py-1 text-[10px] font-bold ring-1 ring-inset ${isValidPincode(pincode) ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'bg-red-50 text-red-700 ring-red-200'}`}
                >
                  {pincode}
                </span>
              ))}
              {!parsedPincodes.length ? <span className="text-[10px] text-muted">No pincodes entered.</span> : null}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Store className="h-4 w-4 text-brand-700" /> Store location</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Pin the shop so customers see it on the live map. The rider’s route uses this as the
              starting point. Saving requires the gateway/map migration to be applied.
            </p>
            <div className="mt-3">
              <LocationPicker
                value={{ latitude: form.latitude, longitude: form.longitude }}
                onChange={(point: GeoPoint | null) => {
                  setForm((current) => ({
                    ...current,
                    latitude: point?.latitude,
                    longitude: point?.longitude,
                  }))
                }}
                fallbackCenter={
                  form.latitude !== undefined && form.longitude !== undefined
                    ? { latitude: form.latitude, longitude: form.longitude }
                    : DEFAULT_MAP_CENTER
                }
                label="Shop pin"
                height={220}
              />
            </div>
            {form.latitude !== undefined && form.longitude !== undefined ? (
              <p className="mt-2 text-[10px] font-semibold text-muted">
                Saved pin: {formatCoordinates({ latitude: form.latitude, longitude: form.longitude })}
              </p>
            ) : null}
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><CreditCard className="h-4 w-4 text-brand-700" /> Payment methods</h2>
            <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted">
              <p>
                <span className="font-bold text-ink">Cash on delivery</span> is always available. The
                rider confirms cash collection when the order is handed over.
              </p>
              <Notice tone={isRazorpayConfigured() ? 'success' : 'info'}>
                {isRazorpayConfigured()
                  ? 'Razorpay is configured. Customers can also pay securely by card, UPI or netbanking; the gateway marks the order paid automatically.'
                  : 'Online gateway payments are not configured yet. Add VITE_RAZORPAY_KEY_ID and deploy the Razorpay functions to show the online option at checkout.'}
              </Notice>
            </div>
          </Card>

          {formError ? <Notice tone="warning" title="Could not save settings">{formError}</Notice> : null}
          <div className="flex justify-end">
            <Button type="submit" loading={saving}><Save className="h-4 w-4" /> Save delivery settings</Button>
          </div>
        </form>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Checkout impact</h2>
            <div className="mt-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-cream p-2.5">
                <span className="text-muted">Under {formatCurrency(threshold)}</span>
                <span className="num font-bold text-ink">{formatCurrency(fee)} fee</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-brand-50 p-2.5">
                <span className="text-brand-900">{formatCurrency(threshold)} and above</span>
                <span className="font-bold text-brand-800">Free delivery</span>
              </div>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-line p-2.5 text-[10px] leading-relaxed text-muted">
              <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
              {parsedPincodes.length} pincodes currently serviceable · {serviceableAddresses} saved
              addresses match.
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Catalog readiness</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {products.filter((product) => product.isAvailable && !product.isArchived && product.stockQty > 0).length}{' '}
              of {products.filter((product) => !product.isArchived).length} active products can currently
              be ordered.
            </p>
            <Link to="/admin/inventory" className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline">
              Review inventory
            </Link>
          </Card>

          <div className="rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
            Distance radius is shown to customers as a guide. Pincode membership is the actual
            serviceability check.
          </div>
        </aside>
      </div>
    </div>
  )
}
