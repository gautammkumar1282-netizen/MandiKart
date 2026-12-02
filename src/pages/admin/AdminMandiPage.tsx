import { useMemo, useRef, useState, type FormEvent } from 'react'
import {
  CalendarDays,
  ChevronDown,
  Plus,
  ReceiptText,
  ShoppingCart,
  Trash2,
  Truck,
  UserRound,
  Warehouse,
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
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { fromPaise, lineTotalRupees, toPaise } from '../../lib/money'
import {
  dateInputValue,
  formatCurrency,
  formatDate,
  formatNumber,
  formatQuantity,
  formatShortDate,
  isWithinRange,
  roundQuantity,
  serverSafeDateInputValue,
} from '../../lib/utils'
import type { MandiPurchase, MandiPurchaseInput } from '../../types'

interface PurchaseLine {
  key: string
  productId: string
  quantity: string
  unitCost: string
}

let lineSequence = 0
function newLine(): PurchaseLine {
  lineSequence += 1
  return { key: `line_${lineSequence}`, productId: '', quantity: '', unitCost: '' }
}

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

export function AdminMandiPage() {
  usePageTitle('Mandi purchases')
  const { products, mandiPurchases, recordMandiPurchase } = useData()
  const { toast } = useFeedback()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [supplier, setSupplier] = useState('')
  const [date, setDate] = useState(serverSafeDateInputValue())
  const [transportCost, setTransportCost] = useState('0')
  const [additionalExpenses, setAdditionalExpenses] = useState('0')
  const [notes, setNotes] = useState('')
  const [appliedToInventory, setAppliedToInventory] = useState(true)
  const [lines, setLines] = useState<PurchaseLine[]>([newLine()])
  const [requestId, setRequestId] = useState(newRequestId)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const activeProducts = products.filter((product) => !product.isArchived)
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const monthStart = new Date()
  monthStart.setDate(1)
  const monthFrom = dateInputValue(monthStart)
  const monthTo = dateInputValue()
  const monthPurchases = mandiPurchases.filter((purchase) => isWithinRange(purchase.date, monthFrom, monthTo))
  const monthCost = monthPurchases.reduce((sum, purchase) => sum + purchase.totalCost, 0)
  const monthUnits = monthPurchases.reduce(
    (sum, purchase) => sum + purchase.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
    0,
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return [...mandiPurchases]
      .filter((purchase) => {
        if (!needle) return true
        return (
          purchase.supplier.toLowerCase().includes(needle) ||
          purchase.items.some((item) => item.productName.toLowerCase().includes(needle)) ||
          purchase.notes.toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [mandiPurchases, query])

  const goodsTotal = lines.reduce((sum, line) => {
    if (!line.productId) return sum
    return sum + lineTotalRupees(Number(line.unitCost) || 0, Number(line.quantity) || 0)
  }, 0)
  const previewTotal = fromPaise(
    toPaise(goodsTotal) +
      toPaise(Math.max(0, Number(transportCost) || 0)) +
      toPaise(Math.max(0, Number(additionalExpenses) || 0)),
  )

  function resetForm() {
    setSupplier('')
    setDate(serverSafeDateInputValue())
    setTransportCost('0')
    setAdditionalExpenses('0')
    setNotes('')
    setAppliedToInventory(true)
    setLines([newLine()])
    setRequestId(newRequestId())
    setError(null)
  }

  function updateLine(key: string, patch: Partial<PurchaseLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
    setError(null)
  }

  function removeLine(key: string) {
    setLines((current) => (current.length > 1 ? current.filter((line) => line.key !== key) : current))
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (savingRef.current) return
    if (!supplier.trim()) {
      setError('Enter the supplier or mandi trader name.')
      return
    }
    if (!date) {
      setError('Choose the purchase date.')
      return
    }
    const validLines = lines.filter((line) => line.productId)
    if (!validLines.length) {
      setError('Add at least one product to the purchase.')
      return
    }
    if (validLines.some((line) => !line.quantity || Number(line.quantity) <= 0)) {
      setError('Every selected product needs a quantity greater than zero.')
      return
    }
    if (validLines.some((line) => line.unitCost === '' || Number(line.unitCost) < 0)) {
      setError('Every selected product needs a unit cost of zero or more.')
      return
    }
    if (Number(transportCost) < 0) {
      setError('Transport cost cannot be negative.')
      return
    }
    if (Number(additionalExpenses) < 0) {
      setError('Additional expenses cannot be negative.')
      return
    }
    const selectedIds = validLines.map((line) => line.productId)
    if (new Set(selectedIds).size !== selectedIds.length) {
      setError('Each product should appear only once. Combine the quantities instead.')
      return
    }

    const input: MandiPurchaseInput = {
      supplier: supplier.trim(),
      date,
      items: validLines.map((line) => ({
        productId: line.productId,
        quantity: Number(line.quantity),
        unitCost: Number(line.unitCost),
      })),
      transportCost: Number(transportCost) || 0,
      additionalExpenses: Number(additionalExpenses) || 0,
      notes: notes.trim(),
      appliedToInventory,
      clientRequestId: requestId,
    }
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      await recordMandiPurchase(input)
      toast.success('Mandi purchase recorded.')
      setOpen(false)
      resetForm()
    } catch (saveError) {
      // Keep the same request id so pressing Save again is idempotent.
      setError(saveError instanceof Error ? saveError.message : 'The purchase could not be recorded.')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Procurement"
        title="Mandi purchases"
        description="Record what was bought, at what cost, and optionally add the quantities to live stock."
        actions={<Button onClick={() => { resetForm(); setOpen(true) }}><Plus className="h-4 w-4" /> New purchase</Button>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Purchases this month" value={monthPurchases.length} hint="Includes transport and other costs" icon={<ShoppingCart className="h-4 w-4" />} />
        <StatCard label="Mandi spend this month" value={formatCurrency(monthCost)} hint="Goods + transport + other expenses" icon={<ReceiptText className="h-4 w-4" />} tone="blue" />
        <StatCard label="Quantity recorded" value={formatNumber(roundQuantity(monthUnits))} hint="Mixed units across products" icon={<Warehouse className="h-4 w-4" />} tone="amber" />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search supplier, product or note"
            label="Search purchases"
            className="flex-1"
          />
          <Badge tone="slate">{mandiPurchases.length} purchase records</Badge>
        </div>

        {filtered.length ? (
          <div className="divide-y divide-line">
            {filtered.map((purchase) => (
              <PurchaseRow key={purchase.id} purchase={purchase} />
            ))}
          </div>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<ShoppingCart className="h-6 w-6" />}
              title="No purchases found"
              description={mandiPurchases.length ? 'Try a different search term.' : 'Record your first mandi purchase to start tracking procurement costs.'}
              action={
                <Button onClick={() => { resetForm(); setOpen(true) }}>
                  <Plus className="h-4 w-4" /> Record a purchase
                </Button>
              }
            />
          </div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => { if (!saving) setOpen(false) }}
        title="Record a mandi purchase"
        description="Add each product bought in this trip. If stock was added, the quantities will be reflected in inventory."
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Purchase total</p>
              <p className="num text-lg font-extrabold text-ink">{formatCurrency(previewTotal)}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
              <Button type="submit" form="mandi-purchase-form" disabled={saving}>
                {saving ? 'Saving...' : 'Save purchase'}
              </Button>
            </div>
          </div>
        }
      >
        <form id="mandi-purchase-form" onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Supplier / trader"
              placeholder="e.g. Ganesh Mandi Traders"
              value={supplier}
              onChange={(event) => { setSupplier(event.target.value); setError(null) }}
              required
            />
            <Input
              label="Purchase date"
              type="date"
              value={date}
              max={serverSafeDateInputValue()}
              onChange={(event) => { setDate(event.target.value); setError(null) }}
              required
            />
          </div>

          <div className="rounded-xl border border-line">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-cream/50 px-3 py-2.5">
              <p className="text-xs font-bold text-ink">Products bought</p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setLines((current) => [...current, newLine()])}>
                <Plus className="h-3.5 w-3.5" /> Add row
              </Button>
            </div>
            <div className="space-y-3 p-3">
              {lines.map((line, index) => {
                const product = productMap.get(line.productId)
                const lineTotal = lineTotalRupees(Number(line.unitCost) || 0, Number(line.quantity) || 0)
                return (
                  <div key={line.key} className="rounded-xl border border-line p-2.5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Item {index + 1}</p>
                      {lines.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-tomato"
                          aria-label={`Remove item ${index + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1.4fr_0.8fr_0.9fr_auto] sm:items-end">
                      <Select
                        label="Product"
                        value={line.productId}
                        onChange={(event) => updateLine(line.key, { productId: event.target.value })}
                      >
                        <option value="">Choose</option>
                        {activeProducts.map((entry) => (
                          <option key={entry.id} value={entry.id}>{entry.name} ({entry.unitLabel})</option>
                        ))}
                      </Select>
                      <Input
                        label={`Quantity${product ? ` (${product.unitLabel})` : ''}`}
                        type="number"
                        min="0.001"
                        step={product?.unit === 'kg' ? '0.25' : '1'}
                        value={line.quantity}
                        onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                        disabled={!product}
                      />
                      <Input
                        label="Unit cost (INR)"
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitCost}
                        onChange={(event) => updateLine(line.key, { unitCost: event.target.value })}
                        disabled={!product}
                      />
                      <div className="pb-1 text-right sm:w-20">
                        <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Line</p>
                        <p className="num text-xs font-bold text-ink">{formatCurrency(lineTotal)}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Transport cost (INR)"
              type="number"
              min="0"
              step="0.01"
              value={transportCost}
              onChange={(event) => { setTransportCost(event.target.value); setError(null) }}
            />
            <Input
              label="Additional expenses (INR)"
              type="number"
              min="0"
              step="0.01"
              value={additionalExpenses}
              onChange={(event) => { setAdditionalExpenses(event.target.value); setError(null) }}
            />
            <div className="flex items-end pb-1 sm:col-span-2">
              <Checkbox
                label="Add quantities to live inventory"
                description="Turn off if this purchase was only recorded for cost tracking."
                checked={appliedToInventory}
                onChange={(event) => setAppliedToInventory(event.target.checked)}
              />
            </div>
            <div className="sm:col-span-2">
              <Textarea
                label="Notes (optional)"
                placeholder="Quality notes, trader phone, vehicle number..."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={2}
              />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-cream/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Purchase summary</p>
            <dl className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Goods value</dt>
                <dd className="num font-semibold text-ink">{formatCurrency(goodsTotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Transport</dt>
                <dd className="num font-semibold text-ink">{formatCurrency(Math.max(0, Number(transportCost) || 0))}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Additional expenses</dt>
                <dd className="num font-semibold text-ink">{formatCurrency(Math.max(0, Number(additionalExpenses) || 0))}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-1.5">
                <dt className="font-bold text-ink">Total landed cost</dt>
                <dd className="num font-extrabold text-ink">{formatCurrency(previewTotal)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              Transport and additional expenses are spread across the lines by value, so each product's
              weighted-average cost includes its share of getting the stock to the store.
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-cream p-3 text-[11px] leading-relaxed text-muted">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
            Recording a purchase adds to the mandi log and updates inventory cost. It is separate from
            day-to-day store expenses and does not change product selling prices.
          </div>

          {error ? <Notice tone="warning" title="Check the purchase">{error}</Notice> : null}
        </form>
      </Modal>
    </div>
  )
}

function PurchaseRow({ purchase }: { purchase: MandiPurchase }) {
  const [expanded, setExpanded] = useState(false)
  const itemCount = purchase.items.reduce((sum, item) => sum + item.quantity, 0)
  const otherExpenses = purchase.transportCost + purchase.additionalExpenses
  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-cream/40"
        aria-expanded={expanded}
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <ShoppingCart className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink">{purchase.supplier}</span>
            <Badge tone={purchase.appliedToInventory ? 'green' : 'slate'}>
              {purchase.appliedToInventory ? 'Stock added' : 'Cost only'}
            </Badge>
          </span>
          <span className="mt-1 block text-[11px] text-muted">
            {formatDate(purchase.date)} - {purchase.items.length} items - {formatNumber(roundQuantity(itemCount))} total units
          </span>
          {purchase.createdByName ? (
            <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
              <UserRound className="h-3 w-3" /> Recorded by {purchase.createdByName}
            </span>
          ) : null}
        </span>
        <span className="text-right">
          <span className="num block text-sm font-extrabold text-ink">{formatCurrency(purchase.totalCost)}</span>
          <span className="mt-0.5 block text-[10px] text-muted">
            {otherExpenses ? `incl. ${formatCurrency(otherExpenses)} other costs` : 'Goods only'}
          </span>
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-muted transition ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded ? (
        <div className="bg-cream/30 px-4 pb-4 pt-1 sm:pl-16">
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-line bg-cream/60 text-[9px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="px-3 py-2 font-semibold">Qty</th>
                  <th className="px-3 py-2 font-semibold">Unit cost</th>
                  <th className="px-3 py-2 font-semibold">Landed / unit</th>
                  <th className="px-3 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {purchase.items.map((item, index) => (
                  <tr key={`${item.productId}_${index}`}>
                    <td className="px-3 py-2 font-semibold text-ink">{item.productName}</td>
                    <td className="num px-3 py-2 text-muted">{formatQuantity(item.quantity, item.unitLabel)}</td>
                    <td className="num px-3 py-2 text-muted">{formatCurrency(item.unitCost)}</td>
                    <td className="num px-3 py-2 text-muted">
                      {formatCurrency(item.landedUnitCost || item.unitCost)}
                      {item.allocatedCost ? (
                        <span className="ml-1 text-[9px] text-muted">(+{formatCurrency(item.allocatedCost)} share)</span>
                      ) : null}
                    </td>
                    <td className="num px-3 py-2 text-right font-bold text-ink">{formatCurrency(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[10px] text-muted">
            <span className="flex items-center gap-1"><Truck className="h-3 w-3" /> Transport {formatCurrency(purchase.transportCost)}</span>
            <span className="flex items-center gap-1"><ReceiptText className="h-3 w-3" /> Additional {formatCurrency(purchase.additionalExpenses)}</span>
            <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Recorded {formatShortDate(purchase.createdAt)}</span>
            {purchase.notes ? <span className="w-full">Note: {purchase.notes}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
