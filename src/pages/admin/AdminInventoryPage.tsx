import { useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  ChevronRight,
  ClipboardList,
  History,
  PackagePlus,
  Pencil,
  Search,
  AlertTriangle,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { StatCard } from '../../components/ui/StatCard'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Field, Input, Select, Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { formatCurrency, formatDateTime, formatQuantity, relativeDay } from '../../lib/utils'
import type { Product, StockMovementType } from '../../types'

type InventoryTab = 'all' | 'low' | 'out'
type EditableMovementType = 'adjustment' | 'spoilage' | 'return'

const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  mandi_purchase: 'Mandi purchase',
  adjustment: 'Correction',
  spoilage: 'Spoilage',
  return: 'Customer return',
  order: 'Order',
  cancellation: 'Cancellation',
}

const MOVEMENT_TONES: Record<StockMovementType, 'green' | 'amber' | 'red' | 'slate' | 'blue'> = {
  mandi_purchase: 'green',
  adjustment: 'blue',
  spoilage: 'red',
  return: 'amber',
  order: 'slate',
  cancellation: 'amber',
}

export function AdminInventoryPage() {
  usePageTitle('Inventory')
  const { products, categories, stockMovements, recordStockMovement } = useData()
  const { toast } = useFeedback()
  const [searchParams] = useSearchParams()
  const initialFilter = searchParams.get('filter')
  const [tab, setTab] = useState<InventoryTab>(initialFilter === 'low' ? 'low' : 'all')
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const initialProduct = searchParams.get('product')
  const [selectedId, setSelectedId] = useState<string | null>(
    initialProduct && products.some((product) => product.id === initialProduct) ? initialProduct : null,
  )
  const [delta, setDelta] = useState('')
  const [movementType, setMovementType] = useState<EditableMovementType>('adjustment')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const active = products.filter((product) => !product.isArchived)
  const low = active.filter((product) => product.stockQty <= product.lowStockThreshold && product.stockQty > 0)
  const out = active.filter((product) => product.stockQty === 0)
  const retailValue = active.reduce((sum, product) => sum + product.stockQty * product.price, 0)
  const costValue = active.reduce((sum, product) => sum + product.stockQty * product.avgCost, 0)
  const selected = products.find((product) => product.id === selectedId)
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories])

  const needle = query.trim().toLowerCase()
  const filtered = active
    .filter((product) => {
      if (tab === 'low' && product.stockQty > product.lowStockThreshold) return false
      if (tab === 'out' && product.stockQty !== 0) return false
      if (categoryId !== 'all' && product.categoryId !== categoryId) return false
      if (needle && !product.name.toLowerCase().includes(needle) && !product.hindiName.toLowerCase().includes(needle)) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      const aRatio = a.stockQty / Math.max(1, a.lowStockThreshold)
      const bRatio = b.stockQty / Math.max(1, b.lowStockThreshold)
      return aRatio - bRatio
    })

  const recentMovements = [...stockMovements]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 15)
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

  function openAdjust(product: Product) {
    setSelectedId(product.id)
    setDelta('')
    setMovementType('adjustment')
    setNote('')
    setError(null)
  }

  function closeAdjust() {
    setSelectedId(null)
    setError(null)
  }

  const entered = Number(delta) || 0
  const signedDelta =
    movementType === 'spoilage' ? -Math.abs(entered) : movementType === 'return' ? Math.abs(entered) : entered
  const newStock = selected ? selected.stockQty + signedDelta : 0

  async function handleAdjust(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    if (!entered) {
      setError('Enter a stock quantity greater than zero.')
      return
    }
    if (movementType === 'spoilage' && selected.stockQty + signedDelta < 0) {
      setError('Spoilage cannot take stock below zero.')
      return
    }
    try {
      await recordStockMovement(selected.id, signedDelta, movementType, note)
      toast.success(`Stock updated for ${selected.name}.`)
      closeAdjust()
    } catch (adjustError) {
      setError(adjustError instanceof Error ? adjustError.message : 'Stock could not be adjusted.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Inventory"
        description="Every stock change is recorded with a reason. Use this instead of editing stock on the product form."
        actions={
          <Link to="/admin/mandi">
            <Button><PackagePlus className="h-4 w-4" /> Record mandi purchase</Button>
          </Link>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active lines" value={active.length} hint="Products in the catalog" icon={<Boxes className="h-4 w-4" />} />
        <StatCard label="Low stock" value={low.length} hint="Above zero, at or below reorder level" icon={<AlertTriangle className="h-4 w-4" />} tone={low.length ? 'amber' : 'slate'} />
        <StatCard label="Out of stock" value={out.length} hint="Unavailable until restocked" icon={<Boxes className="h-4 w-4" />} tone={out.length ? 'red' : 'slate'} />
        <StatCard label="Inventory cost value" value={formatCurrency(costValue)} hint={`Retail value ${formatCurrency(retailValue)}`} icon={<ClipboardList className="h-4 w-4" />} tone="blue" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr] xl:items-start">
        <div className="rounded-2xl border border-line bg-white shadow-soft">
          <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput value={query} onChange={setQuery} placeholder="Search inventory" label="Search inventory" className="flex-1" />
              <Select
                label="Category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="sm:w-48"
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </Select>
            </div>
            <div className="flex gap-1 rounded-xl bg-cream p-1">
              {([
                ['all', 'All'],
                ['low', 'Low'],
                ['out', 'Out'],
              ] as Array<[InventoryTab, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-semibold ${tab === value ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
                >
                  {label}
                  <span className="num ml-1 text-[10px] text-muted">
                    {value === 'all' ? active.length : value === 'low' ? low.length : out.length}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {filtered.length ? (
            <div className="divide-y divide-line">
              {filtered.map((product) => {
                const isOut = product.stockQty === 0
                const isLow = !isOut && product.stockQty <= product.lowStockThreshold
                const percent = Math.min(100, Math.round((product.stockQty / Math.max(1, product.lowStockThreshold * 3)) * 100))
                return (
                  <div key={product.id} className="p-3.5 sm:px-4">
                    <div className="flex items-start gap-3">
                      <img src={product.image} alt="" className="h-12 w-12 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold text-ink">{product.name}</p>
                          {isOut ? <Badge tone="red">Out of stock</Badge> : isLow ? <Badge tone="amber">Low</Badge> : <Badge tone="green">Healthy</Badge>}
                          {!product.isAvailable ? <Badge tone="slate">Hidden</Badge> : null}
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {categoryMap.get(product.categoryId) ?? 'Uncategorised'} - reorder at {formatQuantity(product.lowStockThreshold, product.unitLabel)}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream">
                            <div
                              className={`h-full rounded-full ${isOut ? 'bg-tomato' : isLow ? 'bg-amber-500' : 'bg-brand-600'}`}
                              style={{ width: `${Math.max(isOut ? 0 : 6, percent)}%` }}
                            />
                          </div>
                          <span className={`num shrink-0 text-xs font-bold ${isOut ? 'text-tomato' : isLow ? 'text-amber-700' : 'text-ink'}`}>
                            {formatQuantity(product.stockQty, product.unitLabel)}
                          </span>
                        </div>
                        <p className="mt-1 text-[9px] text-muted">
                          Sells {formatCurrency(product.price)} / {product.unitLabel}
                          {product.avgCost > 0 ? ` - avg cost ${formatCurrency(product.avgCost)}` : ' - cost not recorded'}
                          {product.minOrderQty > 0 ? ` - min ${formatQuantity(product.minOrderQty, product.unitLabel)}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <Button variant="secondary" size="sm" onClick={() => openAdjust(product)}>
                          Adjust
                        </Button>
                        <Link to={`/admin/products/${product.id}`}>
                          <Button variant="ghost" size="sm" className="w-full">
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No stock lines match"
                description="Try a different search, category or filter."
                action={<Button variant="secondary" onClick={() => { setQuery(''); setTab('all'); setCategoryId('all') }}>Clear filters</Button>}
              />
            </div>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
            {filtered.length} stock lines shown. Stock can never go below zero.
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <History className="h-4 w-4 text-brand-700" /> Stock journal
              </h2>
              <p className="mt-0.5 text-[10px] text-muted">Latest movements across the store.</p>
            </div>
            <Badge tone="slate">{stockMovements.length} entries</Badge>
          </div>
          {recentMovements.length ? (
            <div className="max-h-[610px] divide-y divide-line overflow-y-auto">
              {recentMovements.map((movement) => {
                const product = productMap.get(movement.productId)
                const positive = movement.quantity > 0
                return (
                  <div key={movement.id} className="flex items-start gap-3 px-4 py-3">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${positive ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700'}`}>
                      {positive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-ink">
                        {product?.name ?? 'Unknown product'}
                        <span className={`num ${positive ? 'text-brand-700' : 'text-amber-700'}`}>
                          {positive ? '+' : '-'}{formatQuantity(Math.abs(movement.quantity), product?.unitLabel ?? '')}
                        </span>
                        <Badge tone={MOVEMENT_TONES[movement.type]}>{MOVEMENT_LABELS[movement.type]}</Badge>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-muted">{movement.note}</p>
                      <p className="mt-1 text-[9px] text-muted">
                        {relativeDay(movement.createdAt)} - {formatDateTime(movement.createdAt)}
                        {movement.unitCost > 0 ? ` - cost ${formatCurrency(movement.unitCost)}` : ''}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState icon={<History className="h-5 w-5" />} title="No stock movements" description="Mandi purchases and manual adjustments will appear here." />
            </div>
          )}
          <Link to="/admin/mandi" className="flex items-center justify-between border-t border-line px-4 py-3 text-[11px] font-bold text-brand-700 hover:bg-cream/50">
            View mandi purchase history <ChevronRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={closeAdjust}
        title={selected ? `Adjust ${selected.name}` : 'Adjust stock'}
        description="Record a correction, spoilage write-off or customer return. Every change is saved in the stock journal."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeAdjust}>Cancel</Button>
            <Button type="submit" form="stock-adjust-form">Save movement</Button>
          </div>
        }
      >
        {selected ? (
          <form id="stock-adjust-form" onSubmit={handleAdjust} className="space-y-4" noValidate>
            <div className="flex items-center justify-between rounded-xl bg-cream p-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Current stock</p>
                <p className="num mt-0.5 text-lg font-bold text-ink">{formatQuantity(selected.stockQty, selected.unitLabel)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">After change</p>
                <p className={`num mt-0.5 text-lg font-bold ${newStock < 0 ? 'text-tomato' : 'text-brand-800'}`}>
                  {formatQuantity(Math.max(0, newStock), selected.unitLabel)}
                </p>
              </div>
            </div>

            <Field label="Movement type" required>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-cream p-1">
                {([
                  ['adjustment', 'Correction'],
                  ['spoilage', 'Spoilage'],
                  ['return', 'Return'],
                ] as Array<[EditableMovementType, string]>).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => { setMovementType(value); setDelta(''); setError(null) }}
                    className={`min-h-9 rounded-lg text-[11px] font-semibold ${movementType === value ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>

            <Field
              label={movementType === 'spoilage' ? 'Quantity spoiled' : movementType === 'return' ? 'Quantity returned' : 'Stock change'}
              required
              hint={
                movementType === 'spoilage'
                  ? 'This reduces stock. Enter a positive quantity.'
                  : movementType === 'return'
                    ? 'This adds stock back. Enter a positive quantity.'
                    : 'Use a minus sign to remove stock, for example -1.5.'
              }
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  step={selected.unit === 'kg' ? '0.001' : '1'}
                  placeholder={movementType === 'adjustment' ? 'e.g. 5 or -1' : 'e.g. 2'}
                  value={delta}
                  onChange={(event) => { setDelta(event.target.value); setError(null) }}
                  className="flex-1"
                />
                {[1, 5, 10].map((amount) => (
                  <Button
                    key={amount}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setDelta(String(movementType === 'spoilage' ? -amount : amount))}
                  >
                    {movementType === 'spoilage' ? '-' : '+'}{amount}
                  </Button>
                ))}
              </div>
            </Field>
            <Textarea
              label="Reason"
              placeholder={
                movementType === 'spoilage'
                  ? 'e.g. Rotten during sorting, damaged in transit'
                  : movementType === 'return'
                    ? 'e.g. Customer returned unopened pack'
                    : 'e.g. Stock count correction'
              }
              value={note}
              onChange={(event) => { setNote(event.target.value); setError(null) }}
              rows={2}
              required
            />
            {newStock < 0 ? <Notice tone="warning">Stock cannot go below zero.</Notice> : null}
            {error ? <Notice tone="warning" title="Could not update stock">{error}</Notice> : null}
          </form>
        ) : null}
      </Modal>
    </div>
  )
}
