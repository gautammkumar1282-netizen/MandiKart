import { Link } from 'react-router-dom'
import { useData } from '../../context/DataContext'
import { isRazorpayConfigured } from '../../lib/razorpay'

export function CustomerFooter() {
  const { settings } = useData()
  return (
    <footer className="mt-10 border-t border-line bg-cream/70 pb-20 md:mt-16 md:pb-0">
      <div className="page-container grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <p className="text-xl font-extrabold tracking-[-0.045em]">
            <span className="text-brand-700">Mandi</span>
            <span className="text-brand-orange">Kart</span>
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">{settings.tagline}</p>
          <p className="mt-3 max-w-xs text-[11px] leading-relaxed text-muted">
            {isRazorpayConfigured()
              ? 'Cash on delivery and secure online payments are available. Orders and payment status are stored in Supabase.'
              : 'Cash on delivery works now. Online payments appear once Razorpay is configured; catalog and orders are stored in Supabase.'}
          </p>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">Shop</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link to="/products" className="hover:text-brand-800">All products</Link></li>
            <li><Link to="/search" className="hover:text-brand-800">Search</Link></li>
            <li><Link to="/cart" className="hover:text-brand-800">Your cart</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">Your account</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link to="/orders" className="hover:text-brand-800">My orders</Link></li>
            <li><Link to="/account" className="hover:text-brand-800">Profile</Link></li>
            <li><Link to="/account/addresses" className="hover:text-brand-800">Saved addresses</Link></li>
            <li><Link to="/login" className="hover:text-brand-800">Customer sign in</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="page-container flex flex-wrap items-center justify-between gap-2 py-4 text-[11px] text-muted">
          <p>© {new Date().getFullYear()} {settings.storeName}. Fresh vegetables, delivered daily.</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p>Free delivery on orders of ₹{settings.freeDeliveryThreshold} or more.</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
