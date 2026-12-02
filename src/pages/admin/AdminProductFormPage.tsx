import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Save, Sparkles } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { EmptyState } from '../../components/ui/EmptyState'
import { Badge } from '../../components/ui/Badge'
import { ProductImagePicker } from '../../components/admin/ProductImagePicker'
import { validateProductForm, type FieldErrors } from '../../lib/validation'
import { lineTotalRupees } from '../../lib/money'
import { formatCurrency, formatQuantity } from '../../lib/utils'
import type { Product, ProductInput, ProductUnit } from '../../types'

const imageOptions = [
  { value: '/images/tomato.jpg', label: 'Tomato' },
  { value: '/images/onion.jpg', label: 'Onion' },
  { value: '/images/potato.jpg', label: 'Potato' },
  { value: '/images/spinach.jpg', label: 'Spinach' },
  { value: '/images/coriander.jpg', label: 'Coriander' },
  { value: '/images/mint.jpg', label: 'Mint' },
  { value: '/images/carrot.jpg', label: 'Carrot' },
  { value: '/images/radish.jpg', label: 'Radish' },
  { value: '/images/ginger.jpg', label: 'Ginger' },
  { value: '/images/garlic.jpg', label: 'Garlic' },
  { value: '/images/beans.jpg', label: 'Beans' },
  { value: '/images/okra.jpg', label: 'Okra' },
  { value: '/images/brinjal.jpg', label: 'Brinjal' },
  { value: '/images/cabbage.jpg', label: 'Cabbage' },
  { value: '/images/cauliflower.jpg', label: 'Cauliflower' },
  { value: '/images/capsicum.jpg', label: 'Capsicum' },
  { value: '/images/cucumber.jpg', label: 'Cucumber' },
  { value: '/images/peas.jpg', label: 'Peas' },
  { value: '/images/broccoli.jpg', label: 'Broccoli' },
  { value: '/images/corn.jpg', label: 'Corn' },
  { value: '/images/lemon.jpg', label: 'Lemon' },
  { value: '/images/veg-assorted.jpg', label: 'Assorted vegetables' },
]

function initialForm(product?: Product) {
  return {
    name: product?.name ?? '',
    hindiName: product?.hindiName ?? '',
    categoryId: product?.categoryId ?? '',
    description: product?.description ?? '',
    image: product?.image ?? '/images/veg-assorted.jpg',
    price: product ? String(product.price) : '',
    mrp: product?.mrp ? String(product.mrp) : '',
    unit: product?.unit ?? ('kg' as ProductUnit),
    unitLabel: product?.unitLabel ?? 'kg',
    step: product ? String(product.step) : '0.5',
    minOrderQty: product ? String(product.minOrderQty) : '0.5',
    stockQty: product ? String(product.stockQty) : '0',
    lowStockThreshold: product ? String(product.lowStockThreshold) : '5',
    isAvailable: product?.isAvailable ?? true,
    isFeatured: product?.isFeatured ?? false,
    origin: product?.origin ?? 'Ghaziabad',
    storageTip: product?.storageTip ?? '',
  }
}

const defaultUnitLabels: Record<ProductUnit, string> = {
  kg: 'kg',
  piece: 'piece',
  bunch: 'bunch',
  pack: 'pack',
}

export function AdminProductFormPage() {
  const { productId } = useParams()
  const { products, categories, saveProduct } = useData()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const existing = productId ? products.find((product) => product.id === productId) : undefined
  const isEdit = Boolean(productId)

  usePageTitle(isEdit ? `Edit ${existing?.name ?? 'product'}` : 'Add product')

  const [form, setForm] = useState(() => initialForm(existing))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  if (isEdit && !existing) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title="Product not found"
          description="This product may have been removed from the catalog."
          action={<Link to="/admin/products"><Button>Back to products</Button></Link>}
        />
      </div>
    )
  }

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: '' }))
    setFormError(null)
  }

  function handleUnitChange(unit: ProductUnit) {
    setForm((current) => ({
      ...current,
      unit,
      unitLabel: defaultUnitLabels[unit],
      step: unit === 'kg' ? (current.step === '1' ? '0.5' : current.step) : '1',
      minOrderQty: unit === 'kg' ? (Number(current.minOrderQty) > 0 ? current.minOrderQty : '0.5') : '1',
    }))
    setErrors((current) => ({ ...current, unit: '' }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (uploading) {
      setFormError('Wait for the photo to finish uploading before saving.')
      return
    }
    const nextErrors = validateProductForm(form)
    if (!form.image.trim()) nextErrors.image = 'Choose a product image.'
    if (!form.origin.trim()) nextErrors.origin = 'Add the source or market.'
    if (!form.storageTip.trim()) nextErrors.storageTip = 'Add a short storage tip.'
    if (!form.step || Number(form.step) <= 0) nextErrors.step = 'Pack step must be greater than zero.'
    if (!form.lowStockThreshold || Number(form.lowStockThreshold) < 0) {
      nextErrors.lowStockThreshold = 'Enter a reorder level of zero or more.'
    }
    if (form.mrp && Number(form.mrp) < Number(form.price)) {
      nextErrors.mrp = 'MRP should not be lower than the selling price.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      setFormError('Check the highlighted fields before saving.')
      return
    }

    const input: ProductInput = {
      name: form.name.trim(),
      hindiName: form.hindiName.trim(),
      categoryId: form.categoryId,
      description: form.description.trim(),
      image: form.image.trim(),
      price: Number(form.price),
      mrp: form.mrp ? Number(form.mrp) : undefined,
      unit: form.unit,
      unitLabel: form.unitLabel.trim(),
      step: Number(form.step),
      minOrderQty: Number(form.minOrderQty),
      stockQty: Number(form.stockQty),
      lowStockThreshold: Number(form.lowStockThreshold),
      isAvailable: form.isAvailable,
      isFeatured: form.isFeatured,
      origin: form.origin.trim(),
      storageTip: form.storageTip.trim(),
    }

    setSaving(true)
    try {
      await saveProduct(input, existing?.id)
      toast.success(isEdit ? 'Product updated.' : 'Product added to the catalog.')
      navigate('/admin/products')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The product could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const discount =
    form.mrp && Number(form.mrp) > Number(form.price) && Number(form.mrp) > 0
      ? Math.round(((Number(form.mrp) - Number(form.price)) / Number(form.mrp)) * 100)
      : 0

  return (
    <div>
      <Link
        to="/admin/products"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All products
      </Link>
      <PageHeader
        eyebrow="Catalog"
        title={isEdit ? `Edit ${existing?.name}` : 'Add a product'}
        description={
          isEdit
            ? 'Update customer-facing details. Stock quantities are changed from Inventory so every movement is logged.'
            : 'Add a product to the shop with a clear photo, pack size and honest stock level.'
        }
        actions={<Badge tone="slate">{isEdit ? 'Editing product' : 'New product'}</Badge>}
      />

      {existing?.isArchived ? (
        <Notice tone="warning" title="This product is archived" className="mb-4">
          Editing will keep it archived. Restore it from the products list when it is ready to sell.
        </Notice>
      ) : null}

      <form onSubmit={handleSubmit} className="grid gap-5 xl:grid-cols-[1fr_340px] xl:items-start" noValidate>
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Basic details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input
                label="English name"
                placeholder="e.g. Tomato"
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                error={errors.name}
                required
              />
              <Input
                label="Hindi name"
                placeholder="e.g. टमाटर"
                value={form.hindiName}
                onChange={(event) => update('hindiName', event.target.value)}
                error={errors.hindiName}
                required
              />
              <Select
                label="Category"
                value={form.categoryId}
                onChange={(event) => update('categoryId', event.target.value)}
                error={errors.categoryId}
                required
              >
                <option value="">Choose a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name} · {category.hindiName}
                  </option>
                ))}
              </Select>
              <Input
                label="Sold from (origin)"
                placeholder="Ghaziabad"
                value={form.origin}
                onChange={(event) => update('origin', event.target.value)}
                error={errors.origin}
                required
              />
              <Textarea
                label="Short description"
                placeholder="What makes this produce good, and what should customers cook with it?"
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                error={errors.description}
                className="sm:col-span-2"
                rows={3}
                required
              />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Price, pack and stock</h2>
            <p className="mt-1 text-[11px] text-muted">Use the same unit customers will see in the shop.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Selling price (₹)"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={form.price}
                onChange={(event) => update('price', event.target.value)}
                error={errors.price}
                required
              />
              <Input
                label="MRP (optional)"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.mrp}
                onChange={(event) => update('mrp', event.target.value)}
                error={errors.mrp}
                hint="Shown struck through when higher than the selling price."
              />
              <div>
                <Field label="Unit" required hint="Weight is priced per kg. Count-based units use whole numbers.">
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-cream p-1">
                    {(['kg', 'piece', 'bunch', 'pack'] as ProductUnit[]).map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => handleUnitChange(unit)}
                        className={`min-h-9 rounded-lg text-[11px] font-semibold capitalize ${
                          form.unit === unit ? 'bg-white text-ink shadow-sm' : 'text-muted'
                        }`}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
              <Input
                label="Display unit"
                value={form.unitLabel}
                onChange={(event) => update('unitLabel', event.target.value)}
                error={errors.unitLabel}
                hint={
                  form.unit === 'pack'
                    ? 'Describe the pack, e.g. 2 kg box.'
                    : 'Prices are always shown per base unit.'
                }
                disabled={form.unit !== 'pack'}
                required
              />
              <Input
                label="Purchase step"
                type="number"
                min={form.unit === 'kg' ? '0.001' : '1'}
                step={form.unit === 'kg' ? '0.25' : '1'}
                value={form.step}
                onChange={(event) => update('step', event.target.value)}
                error={errors.step}
                hint="Smallest quantity a customer can add."
                required
              />
              <Input
                label="Minimum order quantity"
                type="number"
                min={form.unit === 'kg' ? '0.001' : '1'}
                step={form.unit === 'kg' ? '0.25' : '1'}
                value={form.minOrderQty}
                onChange={(event) => update('minOrderQty', event.target.value)}
                error={errors.minOrderQty}
                hint="Customers cannot check out below this quantity."
                required
              />
              <Input
                label="Stock quantity"
                type="number"
                min="0"
                step={form.unit === 'kg' ? '0.001' : '1'}
                value={form.stockQty}
                onChange={(event) => update('stockQty', event.target.value)}
                error={errors.stockQty}
                disabled={isEdit}
                hint={isEdit ? 'Change stock from Inventory to keep an audit trail.' : 'Starting stock for the new product.'}
                required
              />
              <Input
                label="Low-stock level"
                type="number"
                min="0"
                step={form.unit === 'kg' ? '0.5' : '1'}
                value={form.lowStockThreshold}
                onChange={(event) => update('lowStockThreshold', event.target.value)}
                error={errors.lowStockThreshold}
                hint="Flag the product at or below this quantity."
                required
              />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Photography & storage</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <ProductImagePicker
                value={form.image}
                onChange={(url) => update('image', url)}
                nameHint={form.name}
                error={errors.image}
                presets={imageOptions}
                onUploaded={() => toast.success('Photo uploaded to the products bucket.')}
                onBusyChange={setUploading}
              />
              <Textarea
                label="Storage tip"
                placeholder="How should the customer store this at home?"
                value={form.storageTip}
                onChange={(event) => update('storageTip', event.target.value)}
                error={errors.storageTip}
                className="sm:col-span-2"
                rows={2}
                required
              />
            </div>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card className="overflow-hidden">
            <div className="relative aspect-[4/3] bg-cream">
              <img src={form.image} alt="" className="h-full w-full object-cover" />
              <div className="absolute left-2 top-2 flex gap-1">
                {form.isFeatured ? <Badge tone="lime"><Sparkles className="h-3 w-3" /> Featured</Badge> : null}
                {!form.isAvailable ? <Badge tone="slate">Hidden</Badge> : null}
              </div>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Customer preview</p>
              <div className="mt-1 flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-ink">{form.name || 'Product name'}</p>
                  <p className="text-[11px] text-muted">{form.hindiName || 'हिंदी नाम'}</p>
                </div>
                {discount ? <Badge tone="green">{discount}% off</Badge> : null}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="num text-lg font-extrabold text-ink">{formatCurrency(Number(form.price) || 0)}</p>
                {form.mrp ? <p className="num text-xs text-muted line-through">{formatCurrency(Number(form.mrp))}</p> : null}
              </div>
              <p className="mt-1 text-[10px] text-muted">per {form.unitLabel || 'unit'}</p>
              {form.unit === 'kg' ? (
                <p className="mt-1 text-[10px] text-muted">
                  500 g costs {formatCurrency(lineTotalRupees(Number(form.price) || 0, 0.5))}
                  {Number(form.minOrderQty) > 0
                    ? ` - minimum ${formatQuantity(Number(form.minOrderQty) || 0, 'kg')}`
                    : ''}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted">
                  Minimum {formatQuantity(Number(form.minOrderQty) || 1, form.unitLabel)}
                </p>
              )}
              <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-muted">{form.description || 'A short description will appear here.'}</p>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-bold text-ink">Visibility</h2>
            <Checkbox
              label="Available in the shop"
              description="Customers can add this product to their basket."
              checked={form.isAvailable}
              onChange={(event) => update('isAvailable', event.target.checked)}
            />
            <Checkbox
              label="Feature on the home page"
              description="Shows in the featured products section."
              checked={form.isFeatured}
              onChange={(event) => update('isFeatured', event.target.checked)}
            />
          </Card>

          {formError ? <Notice tone="warning" title="Could not save">{formError}</Notice> : null}

          <div className="flex gap-2">
            <Link to="/admin/products" className="flex-1">
              <Button variant="secondary" className="w-full" type="button">Cancel</Button>
            </Link>
            <Button type="submit" className="flex-1" loading={saving} disabled={uploading}>
              <Save className="h-4 w-4" /> {isEdit ? 'Save changes' : 'Add product'}
            </Button>
          </div>
          <p className="px-1 text-[10px] leading-relaxed text-muted">
            Product changes save immediately to Supabase. Uploaded photos are stored in the public
            products bucket; stock photos come from the app's public assets.
          </p>
        </aside>
      </form>
    </div>
  )
}
