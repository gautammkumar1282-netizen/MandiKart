import { useMemo, useState } from 'react'
import { SlidersHorizontal, Sprout } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { ProductCard } from '../../components/customer/ProductCard'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Input'
import { pluralize } from '../../lib/utils'

type SortValue = 'featured' | 'price-low' | 'price-high' | 'name'

export function ProductListingPage() {
  usePageTitle('All products')
  const { products, settings } = useData()

  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortValue>('featured')
  const [availableOnly, setAvailableOnly] = useState(false)

  const source = useMemo(
    () => products.filter((product) => !product.isArchived),
    [products],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    const results = source.filter((product) => {
      if (availableOnly && (!product.isAvailable || product.stockQty <= 0)) return false
      if (!term) return true
      return (
        product.name.toLowerCase().includes(term) ||
        product.hindiName.includes(term) ||
        product.description.toLowerCase().includes(term)
      )
    })
    return [...results].sort((a, b) => {
      if (sort === 'price-low') return a.price - b.price
      if (sort === 'price-high') return b.price - a.price
      if (sort === 'name') return a.name.localeCompare(b.name)
      return Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name)
    })
  }, [source, query, sort, availableOnly])

  return (
    <div className="page-container py-6 sm:py-8">
      <PageHeader
        eyebrow="The full shelf"
        title="All products"
        description="Everything currently available from the store, sorted by what is fresh and featured."
        actions={
          <span className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-muted shadow-sm">
            {pluralize(filtered.length, 'product')}
          </span>
        }
      />

      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-line bg-white p-3 shadow-soft sm:flex-row sm:items-center">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search products"
          className="flex-1"
        />
        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted" aria-hidden="true" />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortValue)}
              aria-label="Sort products"
              className="h-10 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="featured">Featured first</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </div>
          <Checkbox
            label="Available only"
            checked={availableOnly}
            onChange={(event) => setAvailableOnly(event.target.checked)}
            className="text-xs"
          />
        </div>
      </div>

      {!settings.isAcceptingOrders ? (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          The store is closed for new orders. You can still browse and add items, but checkout is paused.
        </p>
      ) : null}

      {filtered.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Sprout className="h-6 w-6" />}
          title="No products match those filters"
          description="Try a shorter search or include items that are currently out of stock."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('')
                setAvailableOnly(false)
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  )
}
