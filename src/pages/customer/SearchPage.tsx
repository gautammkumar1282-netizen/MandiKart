import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Clock3, Search, Sprout, X } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { SearchInput } from '../../components/ui/SearchInput'
import { ProductCard } from '../../components/customer/ProductCard'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { readStorage, writeStorage } from '../../lib/storage'
import { pluralize } from '../../lib/utils'

const RECENT_KEY = 'sabzi.recent-searches.v1'

export function SearchPage() {
  usePageTitle('Search products')
  const { products } = useData()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const [recent, setRecent] = useState<string[]>(() => readStorage<string[]>(RECENT_KEY, []))

  function setQuery(value: string) {
    setSearchParams(value ? { q: value } : {}, { replace: true })
  }

  const term = query.trim().toLowerCase()
  const results = useMemo(() => {
    if (!term) return []
    return products.filter((product) => {
      if (product.isArchived) return false
      return (
        product.name.toLowerCase().includes(term) ||
        product.hindiName.includes(term) ||
        product.description.toLowerCase().includes(term)
      )
    })
  }, [products, term])

  function remember(value: string) {
    const cleaned = value.trim()
    if (!cleaned) return
    const next = [cleaned, ...recent.filter((entry) => entry.toLowerCase() !== cleaned.toLowerCase())].slice(0, 5)
    setRecent(next)
    writeStorage(RECENT_KEY, next)
  }

  function submit() {
    if (query.trim()) {
      setSearchParams({ q: query.trim() }, { replace: true })
      remember(query)
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  function selectRecent(value: string) {
    setSearchParams({ q: value }, { replace: true })
    remember(value)
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Search the shelves</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">What are you cooking?</h1>
        <p className="mt-2 text-sm text-muted">
          Search by product name or Hindi name. Everything below comes from the live store
          catalogue.
        </p>
        <div className="mt-5">
          <SearchInput
            value={query}
            onChange={setQuery}
            onSubmit={submit}
            autoFocus
            placeholder="Try “tomato”, “पालक” or “leafy”"
            className="[&_input]:h-12 [&_input]:rounded-2xl [&_input]:pl-11 [&_input]:text-[15px]"
          />
        </div>
        {query.trim() ? (
          <p className="mt-3 text-xs text-muted" aria-live="polite">
            {term ? pluralize(results.length, 'result') : ''} for “{query.trim()}”
          </p>
        ) : null}

        {term ? (
          results.length ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {results.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="mt-6">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No match on the shelf"
                description="Try a shorter word or the Hindi name."
                action={
                  <Button variant="secondary" onClick={() => { setQuery(''); setSearchParams({}, { replace: true }) }}>
                    Clear search
                  </Button>
                }
              />
            </div>
          )
        ) : (
          <div className="mt-8 space-y-8">
            {recent.length ? (
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                    <Clock3 className="h-4 w-4 text-brand-700" /> Recent searches
                  </h2>
                  <button
                    type="button"
                    onClick={() => { setRecent([]); writeStorage(RECENT_KEY, []) }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" /> Clear
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {recent.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => selectRecent(entry)}
                      className="rounded-full border border-line bg-white px-3 py-2 text-xs font-medium text-ink shadow-sm hover:border-brand-300"
                    >
                      {entry}
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            <section>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-ink">Shop the full shelf</h2>
                  <p className="mt-1 text-sm text-muted">Browse everything in stock today.</p>
                </div>
                <Link to="/products" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
                  All products <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>

            <section className="rounded-2xl border border-brand-100 bg-brand-50/60 p-5">
              <div className="flex items-center gap-2">
                <Sprout className="h-4 w-4 text-brand-700" />
                <h2 className="text-sm font-bold text-ink">Today’s sample favourites</h2>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {products
                  .filter((product) => product.isFeatured && !product.isArchived)
                  .slice(0, 8)
                  .map((product) => (
                    <Link
                      key={product.id}
                      to={`/product/${product.slug}`}
                      className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                    >
                      {product.name}
                    </Link>
                  ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
