import { useEffect, useState, type ComponentType } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bike,
  Boxes,
  ChevronRight,
  ClipboardList,
  CreditCard,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  ShoppingCart,
  Store,
  Truck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Logo } from '../components/ui/Logo'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useFeedback } from '../components/ui/Feedback'
import { useRouteScroll } from '../hooks/useRouteScroll'
import { cn } from '../lib/utils'

interface NavItem {
  label: string
  to: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
}

const groups: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true },
      { label: 'Orders', to: '/admin/orders', icon: ClipboardList },
      { label: 'Delivery', to: '/admin/delivery', icon: Bike },
    ],
  },
  {
    title: 'Catalog & stock',
    items: [
      { label: 'Products', to: '/admin/products', icon: Package },
      { label: 'Inventory', to: '/admin/inventory', icon: Boxes },
      { label: 'Mandi purchases', to: '/admin/mandi', icon: ShoppingCart },
    ],
  },
  {
    title: 'Business',
    items: [
      { label: 'Customers', to: '/admin/customers', icon: Users },
      { label: 'Signups', to: '/admin/signups', icon: UserPlus },
      { label: 'Employees', to: '/admin/employees', icon: Truck },
      { label: 'Payments', to: '/admin/payments', icon: CreditCard },
      { label: 'Expenses', to: '/admin/expenses', icon: Wallet },
      { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
    ],
  },
  {
    title: 'Settings',
    items: [
      { label: 'Store profile', to: '/admin/settings/store', icon: Store },
      { label: 'Delivery rules', to: '/admin/settings/delivery', icon: IndianRupee },
    ],
  },
]

export function AdminLayout() {
  useRouteScroll()
  const { session, logout } = useAuth()
  const { settings, orders, saveSettings } = useData()
  const { toast, confirm } = useFeedback()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    if (!drawerOpen) return
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = original
    }
  }, [drawerOpen])

  const newOrders = orders.filter((order) => order.status === 'placed').length

  async function handleLogout() {
    const ok = await confirm({
      title: 'Sign out of the owner workspace?',
      description: 'Your store data stays private and backed up.',
      confirmLabel: 'Sign out',
    })
    if (!ok) return
    await logout()
    toast.info('Signed out of the owner workspace.')
    navigate('/admin/login', { replace: true })
  }

  async function toggleStore() {
    const next = !settings.isAcceptingOrders
    try {
      await saveSettings({ isAcceptingOrders: next })
      toast.success(next ? 'The store is now accepting orders.' : 'New orders are now paused.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Store status could not be updated.')
    }
  }

  function renderNav(onNavigate?: () => void) {
    return (
      <>
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <Logo to="/admin" onDark subtitle="Owner console" />
          {onNavigate ? (
            <button
              type="button"
              onClick={onNavigate}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
        <div className="mx-5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-lime-accent" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{settings.storeName}</p>
              <p className="truncate text-[10px] text-white/50">{settings.city} · Owner workspace</p>
            </div>
          </div>
        </div>
        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4" aria-label="Owner navigation">
          {groups.map((group) => (
            <div key={group.title} className="mb-4">
              <p className="px-3 pb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white/35">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-10 items-center gap-4 rounded-xl px-3 text-[13px] font-semibold transition',
                        isActive
                          ? 'bg-white text-brand-900 shadow-sm'
                          : 'text-white/65 hover:bg-white/10 hover:text-white',
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {item.to === '/admin/orders' && newOrders > 0 ? (
                      <span className="num rounded-full bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                        {newOrders}
                      </span>
                    ) : (
                      <ChevronRight className="h-3 w-3 opacity-0" />
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-accent text-xs font-extrabold text-brand-950">
              {session?.name.slice(0, 1) || 'S'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">{session?.name ?? 'Store owner'}</p>
              <p className="truncate text-[10px] text-white/45">{session?.phone}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 flex items-center gap-1 px-1 text-[9px] text-white/35">
            <ReceiptText className="h-3 w-3" /> Owner workspace · live
          </p>
        </div>
      </>
    )
  }

  return (
    <div className="min-h-screen bg-[#f7f5ef]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col bg-brand-950 lg:flex">
        {renderNav()}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="relative flex h-full w-[280px] flex-col bg-brand-950 shadow-lift">
            {renderNav(() => setDrawerOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-30 border-b border-line bg-[#f7f5ef]/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                Owner workspace
              </p>
              <p className="truncate text-sm font-bold text-ink">{settings.storeName}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.isAcceptingOrders}
              onClick={toggleStore}
              className="flex items-center gap-2 rounded-xl border border-line bg-white px-2.5 py-2 text-left shadow-sm transition hover:border-brand-300"
              title="Toggle whether customers can place new orders"
            >
              <span
                className={cn(
                  'relative h-5 w-9 rounded-full transition',
                  settings.isAcceptingOrders ? 'bg-brand-600' : 'bg-slate-300',
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition',
                    settings.isAcceptingOrders ? 'left-[18px]' : 'left-0.5',
                  )}
                />
              </span>
              <span className="hidden text-[11px] font-bold text-ink sm:block">
                {settings.isAcceptingOrders ? 'Open' : 'Paused'}
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void handleLogout()}
              className="hidden lg:inline-flex"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
