import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Logo } from '../components/ui/Logo'
import { useRouteScroll } from '../hooks/useRouteScroll'

interface AuthLayoutProps {
  eyebrow?: string
  headline?: string
  blurb?: string
  subtitle?: string
  backTo?: string | null
  backLabel?: string
  footerLeft?: string
  footerRight?: string
}

export function AuthLayout({
  eyebrow = 'From our mandi to your kitchen',
  headline = 'Fresh sabzi, honestly weighed.',
  blurb = 'MandiKart buys fresh stock each morning and brings it to your door. Free delivery over ₹200 nearby.',
  subtitle = 'Roz ka fresh, ghar tak!',
  backTo = '/',
  backLabel = 'Back to the store',
  footerLeft = 'MandiKart',
  footerRight = 'Secure checkout · Supabase',
}: AuthLayoutProps) {
  useRouteScroll()
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-brand-900 lg:block">
        <img
          src="/images/hero-market.jpg"
          alt="Fresh vegetables arranged at a market stall"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950 via-brand-950/40 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <Logo onDark subtitle={subtitle} />
          <div className="max-w-md">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-lime-accent">
              {eyebrow}
            </p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">
              {headline}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-white/75">{blurb}</p>
            <div className="mt-6 flex items-center gap-2 text-xs text-white/65">
              <ShieldCheck className="h-4 w-4 text-lime-accent" />
              Accounts and orders are stored securely in Supabase.
            </div>
          </div>
          <p className="text-[11px] text-white/40">Rajnagar Extension, Ghaziabad</p>
        </div>
      </div>

      <div className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-8 lg:hidden">
          <Logo subtitle={subtitle} />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md">
            {backTo ? (
              <Link
                to={backTo}
                className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Link>
            ) : null}
            <Outlet />
          </div>
        </div>
        <div className="hidden items-center justify-between px-8 py-5 text-[11px] text-muted lg:flex">
          <span>© {new Date().getFullYear()} {footerLeft}</span>
          <span>{footerRight}</span>
        </div>
      </div>
    </div>
  )
}
