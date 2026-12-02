import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Clock3,
  Mail,
  MapPin,
  Phone,
  Save,
  Store,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Checkbox, Input, Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { Badge } from '../../components/ui/Badge'
import { isValidEmail, isValidPhone } from '../../lib/validation'
import { formatCurrency } from '../../lib/utils'

export function AdminStoreSettingsPage() {
  usePageTitle('Store settings')
  const { settings, saveSettings, orders, products } = useData()
  const { toast } = useFeedback()
  const [form, setForm] = useState({
    storeName: settings.storeName,
    tagline: settings.tagline,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    city: settings.city,
    openingHours: settings.openingHours,
    isAcceptingOrders: settings.isAcceptingOrders,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: '' }))
    setFormError(null)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (form.storeName.trim().length < 2) nextErrors.storeName = 'Enter the store name.'
    if (!isValidPhone(form.phone)) nextErrors.phone = 'Enter a valid 10-digit store phone.'
    if (!isValidEmail(form.email)) nextErrors.email = 'Enter a valid email address.'
    if (!form.address.trim()) nextErrors.address = 'Enter the store address.'
    if (!form.city.trim()) nextErrors.city = 'Enter the city.'
    if (!form.openingHours.trim()) nextErrors.openingHours = 'Add the store opening hours.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      setFormError('Check the highlighted fields before saving.')
      return
    }
    setSaving(true)
    try {
      await saveSettings({
        storeName: form.storeName.trim(),
        tagline: form.tagline.trim(),
        phone: form.phone,
        email: form.email.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        openingHours: form.openingHours.trim(),
        isAcceptingOrders: form.isAcceptingOrders,
      })
      toast.success('Store profile saved.')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Store profile"
        description="The public identity and contact details customers see across the storefront."
        actions={<Badge tone={form.isAcceptingOrders ? 'green' : 'amber'}>{form.isAcceptingOrders ? 'Accepting orders' : 'Orders paused'}</Badge>}
      />

      <div className="mb-4 flex gap-1 rounded-xl bg-cream p-1 sm:max-w-md">
        <Link to="/admin/settings/store" className="flex-1 rounded-lg bg-white px-3 py-2 text-center text-xs font-bold text-ink shadow-sm">
          Store profile
        </Link>
        <Link to="/admin/settings/delivery" className="flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold text-muted hover:text-ink">
          Delivery & checkout
        </Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px] xl:items-start">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Store identity</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input label="Store name" value={form.storeName} onChange={(event) => update('storeName', event.target.value)} error={errors.storeName} leading={<Store className="h-4 w-4" />} required />
              <Input label="Tagline" value={form.tagline} onChange={(event) => update('tagline', event.target.value)} hint="Short line shown near the logo." />
              <Input label="Store phone" type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} error={errors.phone} leading={<Phone className="h-4 w-4" />} required />
              <Input label="Store email" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} error={errors.email} leading={<Mail className="h-4 w-4" />} required />
              <Textarea label="Store address" value={form.address} onChange={(event) => update('address', event.target.value)} error={errors.address} className="sm:col-span-2" rows={2} required />
              <Input label="City" value={form.city} onChange={(event) => update('city', event.target.value)} error={errors.city} leading={<MapPin className="h-4 w-4" />} required />
              <Input label="Opening hours" value={form.openingHours} onChange={(event) => update('openingHours', event.target.value)} error={errors.openingHours} leading={<Clock3 className="h-4 w-4" />} placeholder="7:00 AM – 9:00 PM" required />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Accepting orders</h2>
            <div className="mt-3">
              <Checkbox
                label="The store is open for new orders"
                description="Turning this off keeps the storefront visible but blocks checkout with a clear message."
                checked={form.isAcceptingOrders}
                onChange={(event) => update('isAcceptingOrders', event.target.checked)}
              />
            </div>
          </Card>

          {formError ? <Notice tone="warning" title="Could not save settings">{formError}</Notice> : null}

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" /> Save store profile
            </Button>
          </div>
        </form>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Storefront preview</h2>
            <div className="mt-3 rounded-xl border border-line bg-cream/50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">{form.city || 'Your city'}</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-ink">{form.storeName || 'Store name'}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{form.tagline || 'A short store tagline appears here.'}</p>
              <div className="mt-3 space-y-1 text-[10px] text-muted">
                <p className="flex items-center gap-1.5"><MapPin className="h-3 w-3" /> {form.address || 'Store address'}</p>
                <p className="flex items-center gap-1.5"><Phone className="h-3 w-3" /> {form.phone || 'Phone'}</p>
                <p className="flex items-center gap-1.5"><Clock3 className="h-3 w-3" /> {form.openingHours || 'Opening hours'}</p>
              </div>
            </div>
            <Link to="/admin/settings/delivery" className="mt-3 flex items-center justify-between rounded-xl border border-line p-3 text-[11px] font-semibold text-ink hover:border-brand-300">
              Delivery fees, radius and pincodes <ArrowRight className="h-4 w-4 text-brand-700" />
            </Link>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-cream p-2">
                <p className="num text-sm font-bold text-ink">{orders.length}</p>
                <p className="text-[9px] text-muted">order records</p>
              </div>
              <div className="rounded-lg bg-cream p-2">
                <p className="num text-sm font-bold text-ink">{products.filter((product) => !product.isArchived).length}</p>
                <p className="text-[9px] text-muted">active products</p>
              </div>
            </div>
          </Card>

          <div className="rounded-xl border border-dashed border-line bg-white/60 p-3 text-[10px] leading-relaxed text-muted">
            Delivery fee below the free threshold: {formatCurrency(settings.deliveryFee)}. Free at or
            above {formatCurrency(settings.freeDeliveryThreshold)}.
          </div>
        </aside>
      </div>
    </div>
  )
}
