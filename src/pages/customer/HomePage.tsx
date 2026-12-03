import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  Clock3,
  IndianRupee,
  Leaf,
  MapPin,
  ShoppingBasket,
  Sprout,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { ProductCard } from '../../components/customer/ProductCard'
import { InstallPrompt } from '../../components/customer/InstallPrompt'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { SectionHeading } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { formatCurrency } from '../../lib/utils'

export function HomePage() {
  usePageTitle('Fresh vegetables delivered')
  const { products, settings } = useData()
  const activeProducts = products.filter((product) => !product.isArchived)
  const featured = activeProducts.filter((product) => product.isFeatured && product.isAvailable).slice(0, 8)
  const cheapest = [...activeProducts].sort((a, b) => a.price - b.price)[0]

  return (
    <div>
      <section className="relative overflow-hidden border-b border-line bg-cream/50">
        <div className="page-container grid items-center gap-8 py-8 sm:py-12 lg:grid-cols-[1.02fr_0.98fr] lg:py-16">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green" className="bg-white">
                <Sprout className="h-3 w-3" /> Hand-picked fresh this morning
              </Badge>
              <Badge tone="amber" className="bg-white">
                <MapPin className="h-3 w-3" /> {settings.deliveryRadiusKm} km delivery
              </Badge>
            </div>
            <h1 className="mt-5 max-w-xl text-balance text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-ink sm:text-5xl lg:text-6xl">
              Fresh from the mandi, straight to your kitchen.
            </h1>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted sm:text-base">
              MandiKart hand-picks vegetables from the mandi — weighed and packed at the store, then
              delivered to your door across {settings.city}.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to="/products">
                <Button size="lg">
                  <ShoppingBasket className="h-4 w-4" />
                  Shop fresh picks
                </Button>
              </Link>
            </div>
            <div className="mt-7 grid max-w-lg grid-cols-3 gap-3 border-t border-line pt-5">
              <div>
                <p className="flex items-center gap-1 text-sm font-bold text-ink">
                  <IndianRupee className="h-4 w-4 text-brand-700" />
                  {settings.freeDeliveryThreshold}+
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">Free delivery</p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-sm font-bold text-ink">
                  <Clock3 className="h-4 w-4 text-brand-700" />
                  Same day
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">Local delivery</p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-sm font-bold text-ink">
                  <BadgeCheck className="h-4 w-4 text-brand-700" />
                  COD & online
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">Your choice</p>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="relative overflow-hidden rounded-[2rem] border border-white bg-white shadow-lift">
              <img
                src="/images/hero-market.jpg"
                alt="A market display filled with fresh vegetables"
                className="aspect-[4/3] w-full object-cover"
                fetchPriority="high"
              />
              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-2xl border border-white/60 bg-white/95 p-3 shadow-soft backdrop-blur sm:inset-x-4 sm:bottom-4 sm:p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Leaf className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-ink">Today’s fresh picks</p>
                    <p className="text-[10px] text-muted">Small batches, sorted by hand</p>
                  </div>
                </div>
                {cheapest ? (
                  <div className="text-right">
                    <p className="text-[10px] text-muted">Starting at</p>
                    <p className="num text-sm font-extrabold text-brand-800">
                      {formatCurrency(cheapest.price)}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="absolute -left-3 top-5 hidden rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-soft sm:flex sm:items-center sm:gap-2">
              <Bike className="h-4 w-4 text-brand-700" />
              <div>
                <p className="text-[10px] font-bold text-ink">Free over ₹{settings.freeDeliveryThreshold}</p>
                <p className="text-[9px] text-muted">Otherwise ₹{settings.deliveryFee} delivery</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="page-container">
        {!settings.isAcceptingOrders ? (
          <Notice tone="warning" title="The store is closed for new orders" className="mt-5">
            You can browse and build a cart, but checkout is paused until the owner reopens the store.
          </Notice>
        ) : null}

        <section className="border-t border-line py-10 sm:py-12">
          <SectionHeading
            eyebrow="Fresh picks"
            title="Good things in season"
            description="A small edit from today’s fresh stock."
            action={
              <Link to="/products" className="text-xs font-bold text-brand-700 hover:underline">
                Shop all vegetables
              </Link>
            }
          />
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>

        <section className="grid gap-6 border-t border-line py-10 sm:py-14 lg:grid-cols-2 lg:items-center">
          <div className="order-2 lg:order-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">
              A small local business
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Bought in small lots. Sold at a fair price.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted">
              We buy fresh stock directly, choose every lot ourselves and bring it back to the shop.
              There is no warehouse in between and no multi-vendor marketplace.
            </p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-white p-4">
                <dt className="flex items-center gap-2 text-sm font-bold text-ink">
                  <MapPin className="h-4 w-4 text-brand-700" /> Neighbourhood delivery
                </dt>
                <dd className="mt-1.5 text-xs leading-relaxed text-muted">
                  We deliver only within {settings.deliveryRadiusKm} km, so the produce spends less
                  time in a bag.
                </dd>
              </div>
              <div className="rounded-2xl border border-line bg-white p-4">
                <dt className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Sprout className="h-4 w-4 text-brand-700" /> Sorted by hand
                </dt>
                <dd className="mt-1.5 text-xs leading-relaxed text-muted">
                  Every order is packed after it is placed, not picked from a pre-packed shelf.
                </dd>
              </div>
            </dl>
            <div className="mt-6">
              <Link to="/products">
                <Button variant="secondary">
                  See today’s picks <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
          <div className="order-1 overflow-hidden rounded-[2rem] border border-line bg-white p-2 shadow-soft lg:order-2">
            <img
              src="/images/market2.jpg"
              alt="Fresh produce at the local vegetable market"
              className="aspect-[4/3] w-full rounded-[1.5rem] object-cover"
              loading="lazy"
            />
          </div>
        </section>
      </div>

      <section className="border-y border-line bg-brand-900 py-10 text-white sm:py-12">
        <div className="page-container">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-lime-accent">
                How it works
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                From the mandi to your kitchen
              </h2>
            </div>
            <p className="text-xs text-white/60">No subscriptions. No minimum order.</p>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: ShoppingBasket,
                title: 'Pick your items',
                text: 'Choose quantities in the units you actually cook with.',
              },
              {
                icon: Leaf,
                title: 'We weigh and pack',
                text: 'Your order is packed fresh at the store after confirmation.',
              },
              {
                icon: Bike,
                title: 'Delivered nearby',
                text: `Our rider brings it within ${settings.deliveryRadiusKm} km. ${settings.deliveryEstimate}.`,
              },
            ].map((step, index) => {
              const Icon = step.icon
              return (
                <div key={step.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-accent text-brand-950">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="num text-xs font-bold text-white/35">0{index + 1}</span>
                  </div>
                  <h3 className="mt-4 text-sm font-bold">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-white/65">{step.text}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>
      <InstallPrompt />
    </div>
  )
}
