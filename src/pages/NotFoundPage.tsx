import { Link } from 'react-router-dom'
import { ArrowLeft, Compass, Home, ShoppingBasket } from 'lucide-react'
import { usePageTitle } from '../hooks/usePageTitle'
import { Button } from '../components/ui/Button'
import { Logo } from '../components/ui/Logo'

interface NotFoundPageProps {
  homePath?: string
  homeLabel?: string
  browsePath?: string | null
  description?: string
}

export function NotFoundPage({
  homePath = '/',
  homeLabel = 'Back to store',
  browsePath = '/products',
  description = 'The link may be outdated or mistyped. Head back to the store to keep shopping.',
}: NotFoundPageProps) {
  usePageTitle('Page not found')

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f6f1] px-4 py-12">
      <div className="w-full max-w-lg text-center">
        <Logo to={homePath} />
        <div className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-900 text-lime-accent shadow-soft">
          <Compass className="h-7 w-7" />
        </div>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-700">404 · Not found</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">This page is not in the basket.</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted">{description}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to={homePath}><Button><Home className="h-4 w-4" /> {homeLabel}</Button></Link>
          {browsePath ? (
            <Link to={browsePath}>
              <Button variant="secondary"><ShoppingBasket className="h-4 w-4" /> Browse products</Button>
            </Link>
          ) : null}
        </div>

        <Link to={homePath} className="mt-6 inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-brand-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Return
        </Link>
      </div>
    </div>
  )
}
