import { useState, type FormEvent } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Download, MapPin, Search, ShoppingBasket, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../ui/Feedback'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { cn } from '../../lib/utils'
import { Logo } from '../ui/Logo'

const navItems = [
  { label: 'Home', to: '/', end: true },
  { label: 'Shop', to: '/products' },
  { label: 'My orders', to: '/orders' },
]

export function CustomerHeader() {
  const { settings } = useData()
  const { itemCount } = useCart()
  const { session, logout } = useAuth()
  const { canInstall, installed, install } = useInstallPrompt()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [installing, setInstalling] = useState(false)

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search')
  }

  async function handleInstall() {
    if (installing) return
    if (!canInstall) {
      toast.info('Open the browser menu and choose "Install app" or "Add to Home screen".')
      return
    }
    setInstalling(true)
    const outcome = await install()
    setInstalling(false)
    if (outcome === 'accepted') toast.success('MandiKart is installing on this device.')
    else if (outcome === 'unavailable') {
      toast.info('Open the browser menu and choose "Install app" or "Add to Home screen".')
    }
  }

  return (
    <>
      <div className="bg-brand-900 text-white">
        <div className="page-container flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 text-[11px] font-medium">
          <p className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-orange" />
            {settings.isAcceptingOrders
              ? `${settings.tagline || 'Fresh vegetables, delivered'} · Free delivery over ₹${settings.freeDeliveryThreshold}`
              : 'Store is currently closed for new orders'}
          </p>
          <p className="hidden items-center gap-1.5 text-white/75 sm:flex">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            Delivering within {settings.deliveryRadiusKm} km of {settings.city}
          </p>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-line/80 bg-white/95 backdrop-blur">
        <div className="page-container flex h-16 items-center gap-4">
          <Logo />

          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                    isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-cream hover:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <form
            onSubmit={submitSearch}
            role="search"
            className="relative ml-auto hidden w-full max-w-56 lg:block"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="h-10 w-full rounded-xl border border-line bg-cream/60 pl-9 pr-3 text-sm outline-none transition focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
            />
          </form>

          <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
            {!installed ? (
              <button
                type="button"
                onClick={() => void handleInstall()}
                disabled={installing}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink transition hover:bg-cream disabled:opacity-60"
                aria-label="Install the MandiKart app"
                title="Install the MandiKart app"
              >
                <Download className="h-5 w-5" />
              </button>
            ) : null}
            <Link
              to="/search"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-cream lg:hidden"
              aria-label="Search products"
            >
              <Search className="h-5 w-5" />
            </Link>
            <Link
              to="/account"
              className="hidden h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-ink hover:bg-cream md:flex"
            >
              <UserRound className="h-5 w-5" />
              <span className="max-w-24 truncate">{session?.name.split(' ')[0] ?? 'Account'}</span>
            </Link>
            <Link
              to="/cart"
              className="relative flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl bg-brand-700 px-3 text-white hover:bg-brand-800"
              aria-label={`Cart with ${itemCount} items`}
            >
              <ShoppingBasket className="h-5 w-5" />
              <span className="hidden text-xs font-bold sm:inline">Cart</span>
              {itemCount > 0 ? (
                <span className="num absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-brand-orange px-1 text-[10px] font-extrabold text-ink">
                  {itemCount}
                </span>
              ) : null}
            </Link>
          </div>
        </div>
      </header>

      {!settings.isAcceptingOrders ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          The store is not accepting new orders right now.{' '}
          <Link to="/products" className="underline underline-offset-2">
            You can still browse the shelves.
          </Link>
        </div>
      ) : null}
      {session && session.role !== 'customer' ? (
        <div className="border-b border-line bg-cream px-4 py-2 text-center text-xs text-muted">
          Signed in as {session.role}.{' '}
          <button
            type="button"
            onClick={() => void logout()}
            className="font-semibold text-brand-700 underline underline-offset-2"
          >
            Sign out to shop
          </button>
        </div>
      ) : null}
    </>
  )
}
