import { NavLink, useLocation } from 'react-router-dom'
import { Home, ReceiptText, ShoppingBasket, Sprout, UserRound } from 'lucide-react'
import { useCart } from '../../context/CartContext'
import { cn } from '../../lib/utils'

const items = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Shop', to: '/products', icon: Sprout, match: ['/products', '/product/'] },
  { label: 'Cart', to: '/cart', icon: ShoppingBasket },
  { label: 'Orders', to: '/orders', icon: ReceiptText, match: ['/orders'] },
  { label: 'Account', to: '/account', icon: UserRound, match: ['/account', '/profile', '/addresses'] },
]

export function BottomNav() {
  const { itemCount } = useCart()
  const { pathname } = useLocation()
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Customer navigation"
    >
      <div className="grid h-16 grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => {
                const matched = item.match?.some((path) => pathname.startsWith(path))
                const active = isActive || Boolean(matched)
                return cn(
                  'relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
                  active ? 'text-brand-800' : 'text-muted',
                )
              }}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.label === 'Cart' && itemCount > 0 ? (
                  <span className="num absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-tomato px-1 text-[9px] font-bold text-white">
                    {itemCount}
                  </span>
                ) : null}
              </span>
              {item.label}
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
