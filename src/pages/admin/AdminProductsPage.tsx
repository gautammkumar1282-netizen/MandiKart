import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  Boxes,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Search,
  AlertTriangle,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Input'
import { StatCard } from '../../components/ui/StatCard'
import { formatCurrency, formatQuantity } from '../../lib/utils'

type ProductTab = 'all' | 'available' | 'unavailable' | 'low' | 'archived'

export function AdminProductsPage() {
  usePageTitle('Products')
  const { products, categories, setProductAvailability, archiveProduct } = useData()
  const { toast, confirm } = useFeedback()
  const [searchParams] = useSearchParams()
  const initialTab = (searchParams.get('tab') as ProductTab | null) ?? 'all'
  const [tab, setTab] = useState<ProductTab>(
    ['all', 'available', 'unavailable', 'low', 'archived'].includes(initialTab) ? initialTab : 'all',
  )
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('')

  const activeProducts = products.filter((product) => !product.isArchived)
  const lowCount = activeProducts.filter((product) => product.stockQty <= product.lowStockThreshold).length
  const hiddenCount = activeProducts.filter((product) => !product.isAvailable).length

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return products
      .filter((product) => {
        if (tab === 'archived' && !product.isArchived) return false
        if (tab !== 'archived' && product.isArchived) return false
        if (tab === 'available' && !product.isAvailable) return false
        if (tab === 'unavailable' && product.isAvailable) return false
        if (tab === 'low' && product.stockQty > product.lowStockThreshold) return false
        if (categoryId && product.categoryId !== categoryId) return false
        if (
          needle &&
          !product.name.toLowerCase().includes(needle) &&
          !product.hindiName.toLowerCase().includes(needle) &&
          !product.slug.includes(needle)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [products, tab, query, categoryId])

  async function handleArchive(id: string, name: string, archived: boolean) {
    const ok = await confirm({
      title: archived ? `Restore ${name}?` : `Archive ${name}?`,
      description: archived
        ? 'The product will appear in the catalog again. Stock and pricing stay unchanged.'
        : 'The product will be hidden from the shop and cannot be ordered. Existing order records keep their details.',
      confirmLabel: archived ? 'Restore product' : 'Archive product',
      tone: archived ? 'default' : 'danger',
    })
    if (!ok) return
    try {
      await archiveProduct(id, !archived)
      toast.success(archived ? `${name} restored.` : `${name} archived.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The product could not be updated.')
    }
  }

  async function handleAvailability(id: string, name: string, available: boolean) {
    try {
      await setProductAvailability(id, available)
      toast.success(available ? `${name} is visible in the shop.` : `${name} hidden from new orders.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Availability could not be updated.')
    }
  }

  const tabs: Array<{ value: ProductTab; label: string; count: number }> = [
    { value: 'all', label: 'All active', count: activeProducts.length },
    { value: 'available', label: 'Live', count: activeProducts.length - hiddenCount },
    { value: 'unavailable', label: 'Hidden', count: hiddenCount },
    { value: 'low', label: 'Low stock', count: lowCount },
    { value: 'archived', label: 'Archived', count: products.filter((product) => product.isArchived).length },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Manage the products customers see, their prices, pack sizes and availability."
        actions={
          <>
            <Link to="/admin/products/new">
              <Button><Plus className="h-4 w-4" /> Add product</Button>
            </Link>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Active products" value={activeProducts.length} hint={`${categories.length} categories`} icon={<Package className="h-4 w-4" />} />
        <StatCard label="Low stock" value={lowCount} hint="At or below reorder level" icon={<AlertTriangle className="h-4 w-4" />} tone={lowCount ? 'amber' : 'slate'} />
        <StatCard label="Hidden from shop" value={hiddenCount} hint="Still visible in the owner workspace" icon={<EyeOff className="h-4 w-4" />} tone="slate" />
      </div>

      <div className="rounded-2xl border border-line bg-white shadow-soft">
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search by name, Hindi name or slug"
              label="Search products"
              className="flex-1"
            />
            <Select
              aria-label="Filter by category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="sm:w-52"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </Select>
          </div>
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-cream p-1">
            {tabs.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  tab === item.value ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
                <span className={`num rounded-full px-1.5 py-0.5 text-[10px] ${tab === item.value ? 'bg-brand-50 text-brand-800' : 'bg-white text-muted'}`}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {filtered.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-cream/50 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Product</th>
                    <th className="px-4 py-2.5 font-semibold">Category</th>
                    <th className="px-4 py-2.5 font-semibold">Price</th>
                    <th className="px-4 py-2.5 font-semibold">Stock</th>
                    <th className="px-4 py-2.5 font-semibold">Shop</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((product) => {
                    const archived = product.isArchived
                    const low = product.stockQty <= product.lowStockThreshold
                    return (
                      <tr key={product.id} className="hover:bg-cream/30">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img src={product.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink">{product.name}</p>
                              <p className="truncate text-[10px] text-muted">{product.hindiName} · {product.unitLabel}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-muted">{categoryMap.get(product.categoryId)?.name ?? '—'}</td>
                        <td className="px-4 py-3">
                          <p className="num font-bold text-ink">{formatCurrency(product.price)}</p>
                          {product.mrp ? <p className="num text-[10px] text-muted line-through">{formatCurrency(product.mrp)}</p> : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`num font-bold ${product.stockQty === 0 ? 'text-tomato' : low ? 'text-amber-700' : 'text-ink'}`}>
                            {formatQuantity(product.stockQty, product.unitLabel)}
                          </span>
                          {low ? <p className="text-[9px] text-amber-700">Reorder at {product.lowStockThreshold}</p> : null}
                        </td>
                        <td className="px-4 py-3">
                          {archived ? (
                            <Badge tone="slate">Archived</Badge>
                          ) : (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={product.isAvailable}
                              onClick={() => handleAvailability(product.id, product.name, !product.isAvailable)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold ${
                                product.isAvailable ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {product.isAvailable ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                              {product.isAvailable ? 'Live' : 'Hidden'}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Link to={`/admin/products/${product.id}/edit`}>
                              <Button variant="ghost" size="sm"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                            </Link>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleArchive(product.id, product.name, archived)}
                              aria-label={archived ? `Restore ${product.name}` : `Archive ${product.name}`}
                            >
                              {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {filtered.map((product) => {
                const archived = product.isArchived
                const low = product.stockQty <= product.lowStockThreshold
                return (
                  <div key={product.id} className="p-3.5">
                    <div className="flex items-start gap-3">
                      <img src={product.image} alt="" className="h-14 w-14 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-ink">{product.name}</p>
                        <p className="text-[10px] text-muted">{product.hindiName} · {categoryMap.get(product.categoryId)?.name ?? '—'}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <p className="num text-xs font-bold text-ink">{formatCurrency(product.price)}</p>
                          <span className={`num text-[10px] ${low ? 'text-amber-700' : 'text-muted'}`}>
                            {formatQuantity(product.stockQty, product.unitLabel)} in stock
                          </span>
                          {archived ? <Badge tone="slate">Archived</Badge> : <Badge tone={product.isAvailable ? 'green' : 'slate'}>{product.isAvailable ? 'Live' : 'Hidden'}</Badge>}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link to={`/admin/products/${product.id}/edit`} className="flex-1">
                        <Button variant="secondary" size="sm" className="w-full"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                      </Link>
                      <Link to={`/admin/inventory?product=${product.id}`} className="flex-1">
                        <Button variant="secondary" size="sm" className="w-full"><Boxes className="h-3.5 w-3.5" /> Stock</Button>
                      </Link>
                      {!archived ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleAvailability(product.id, product.name, !product.isAvailable)}
                        >
                          {product.isAvailable ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {product.isAvailable ? 'Hide' : 'Show'}
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleArchive(product.id, product.name, archived)}
                      >
                        {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        {archived ? 'Restore' : 'Archive'}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No products match"
              description="Try another search, category or status filter."
              action={
                <Button variant="secondary" onClick={() => { setQuery(''); setCategoryId(''); setTab('all') }}>
                  Clear filters
                </Button>
              }
            />
          </div>
        )}
        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Showing {filtered.length} of {products.length} product records. Archived products stay out of the customer catalog.
        </div>
      </div>
    </div>
  )
}
