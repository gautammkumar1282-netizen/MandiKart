import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Download,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ReceiptText,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useCart } from '../../context/CartContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { formatCurrency, formatDate } from '../../lib/utils'
import { isValidEmail } from '../../lib/validation'
import type { OrderStatus } from '../../types'

export function ProfilePage() {
  usePageTitle('Your account')
  const { session, logout, updateProfile } = useAuth()
  const { customers, orders, addresses, settings } = useData()
  const { clearCart } = useCart()
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()
  const { canInstall, installed, isIos, install } = useInstallPrompt()
  const [installing, setInstalling] = useState(false)
  const [showInstallHelp, setShowInstallHelp] = useState(false)

  const customer = session ? customers.find((entry) => entry.id === session.userId) : undefined
  const customerOrders = useMemo(
    () => orders.filter((order) => order.customerId === customer?.id),
    [orders, customer?.id],
  )
  const delivered = customerOrders.filter((order) => order.status === 'delivered')
  const active = customerOrders.filter((order) =>
    ['placed', 'confirmed', 'packed', 'assigned', 'picked_up', 'out_for_delivery'].includes(order.status),
  )
  const totalSpent = delivered.reduce((sum, order) => sum + order.total, 0)
  const customerAddresses = addresses.filter((address) => address.customerId === customer?.id)

  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [error, setError] = useState<string | null>(null)

  if (!customer) return null

  function openEdit() {
    setName(customer?.name ?? '')
    setEmail(customer?.email ?? '')
    setError(null)
    setEditing(true)
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || name.trim().length < 2) {
      setError('Enter your full name.')
      return
    }
    if (!email.trim() || !isValidEmail(email)) {
      setError('Enter the email address used to sign in.')
      return
    }
    try {
      await updateProfile({ name, email })
      setEditing(false)
      toast.success('Profile updated.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Profile could not be updated.')
    }
  }

  async function handleLogout() {
    const ok = await confirm({
      title: 'Sign out of MandiKart?',
      description: 'Your cart will stay on this device. You will need your password to sign in again.',
      confirmLabel: 'Sign out',
      tone: 'danger',
    })
    if (!ok) return
    clearCart()
    await logout()
    toast.info('Signed out.')
    navigate('/')
  }

  async function handleInstall() {
    if (installing) return
    if (!canInstall) {
      setShowInstallHelp(true)
      // iOS has no programmatic install API. Opening the Share sheet is the
      // closest direct action: "Add to Home Screen" lives inside it.
      if (isIos && typeof navigator.share === 'function') {
        // The share sheet itself is the feedback. Do not hold the button in a
        // loading state while it is open, and ignore a cancelled share.
        void navigator
          .share({
            title: 'MandiKart',
            text: 'Fresh vegetables from the mandi, delivered to your door.',
            url: window.location.origin,
          })
          .catch(() => {})
        return
      }
      toast.info(
        isIos
          ? 'Tap the Share button in Safari, then choose "Add to Home Screen".'
          : 'Open the browser menu and choose "Install app" or "Add to Home screen".',
      )
      return
    }
    setInstalling(true)
    const outcome = await install()
    setInstalling(false)
    if (outcome === 'accepted') {
      toast.success('MandiKart is installing on this device.')
    } else if (outcome === 'dismissed') {
      toast.info('Install cancelled. You can install any time from the browser menu.')
    } else {
      setShowInstallHelp(true)
      toast.info('Open the browser menu and choose Install app or Add to Home screen.')
    }
  }

  return (
    <div className="page-container py-6 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Your account</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Hello, {customer.name.split(' ')[0]}.</h1>
          <p className="mt-1 text-sm text-muted">Your saved details, addresses and orders live here.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-4 border-b border-line bg-gradient-to-br from-brand-50 to-white p-5">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-xl font-extrabold text-white">
                {customer.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-ink">{customer.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {customer.phone}</span>
                  {customer.email ? (
                    <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {customer.email}</span>
                  ) : null}
                </p>
                <p className="mt-1 text-[10px] text-muted">Customer since {formatDate(customer.createdAt)}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={openEdit}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            </div>
            <div className="grid grid-cols-3 divide-x divide-line">
              <div className="p-4 text-center">
                <p className="num text-xl font-extrabold text-ink">{customerOrders.length}</p>
                <p className="mt-0.5 text-[10px] font-medium text-muted">Orders</p>
              </div>
              <div className="p-4 text-center">
                <p className="num text-xl font-extrabold text-ink">{active.length}</p>
                <p className="mt-0.5 text-[10px] font-medium text-muted">Active</p>
              </div>
              <div className="p-4 text-center">
                <p className="num text-xl font-extrabold text-ink">{formatCurrency(totalSpent)}</p>
                <p className="mt-0.5 text-[10px] font-medium text-muted">Delivered spend</p>
              </div>
            </div>
          </Card>

          {active.length ? (
            <Card className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-ink">Orders in progress</h2>
                <Link to="/orders" className="text-xs font-bold text-brand-700 hover:underline">View all</Link>
              </div>
              <div className="mt-3 space-y-2">
                {active.slice(0, 3).map((order) => (
                  <Link
                    key={order.id}
                    to={`/orders/${order.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 hover:border-brand-300"
                  >
                    <div>
                      <p className="text-xs font-bold text-ink">{order.orderNumber}</p>
                      <p className="mt-0.5 text-[10px] text-muted">{order.items.length} item types · {formatCurrency(order.total)}</p>
                    </div>
                    <Badge tone="amber">{statusLabel(order.status)}</Badge>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <Link to="/orders" className="group rounded-2xl border border-line bg-white p-4 shadow-soft transition hover:border-brand-300">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><ReceiptText className="h-5 w-5" /></span>
                <ArrowRight className="h-4 w-4 text-muted transition group-hover:text-brand-700" />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">My orders</p>
              <p className="mt-0.5 text-[11px] text-muted">Track active orders and reopen old ones.</p>
            </Link>
            <Link to="/account/addresses" className="group rounded-2xl border border-line bg-white p-4 shadow-soft transition hover:border-brand-300">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><MapPin className="h-5 w-5" /></span>
                <ArrowRight className="h-4 w-4 text-muted transition group-hover:text-brand-700" />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">Saved addresses</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {customerAddresses.length} {customerAddresses.length === 1 ? 'address' : 'addresses'} saved.
              </p>
            </Link>
          </div>

          <Button variant="secondary" onClick={handleLogout} className="w-full sm:w-auto">
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>

        <aside className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-bold text-ink">Install the MandiKart app</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Add MandiKart to your home screen for a full-screen shopping experience.
            </p>
            {installed ? (
              <Notice tone="success" className="mt-3">MandiKart is installed on this device.</Notice>
            ) : (
              <>
                <Button className="mt-3 w-full" onClick={() => void handleInstall()} loading={installing}>
                  <Download className="h-4 w-4" /> Install app
                </Button>
                {!canInstall && showInstallHelp ? (
                  <p className="mt-2 rounded-xl bg-cream p-3 text-[11px] leading-relaxed text-muted">
                    {isIos
                      ? 'Choose “Add to Home Screen” in the Share sheet. If that option is missing, open this page in Safari and use Share → Add to Home Screen.'
                      : 'Open the browser menu and choose “Install app” or “Add to Home screen”.'}
                  </p>
                ) : null}
              </>
            )}
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <UserRound className="h-4 w-4 text-brand-700" /> Store details
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">{settings.address}, {settings.city}</p>
            <p className="mt-1 text-xs text-muted">{settings.openingHours}</p>
            <a href={`tel:${settings.phone}`} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline">
              <Phone className="h-3.5 w-3.5" /> Call the store
            </a>
          </Card>
        </aside>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit your profile"
        description="Your email address is used to sign in. You can update your name and email here."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" form="profile-form">Save changes</Button>
          </div>
        }
      >
        <form id="profile-form" onSubmit={saveProfile} className="space-y-4">
          <Input
            label="Full name"
            value={name}
            onChange={(event) => { setName(event.target.value); setError(null) }}
            required
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(event) => { setEmail(event.target.value); setError(null) }}
            required
          />
          <Input label="Mobile number" value={customer.phone} disabled hint="Contact the store if your number changes." />
          {error ? <p className="text-xs font-semibold text-tomato" role="alert">{error}</p> : null}
        </form>
      </Modal>
    </div>
  )
}

function statusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    placed: 'Placed',
    confirmed: 'Confirmed',
    packed: 'Packed',
    assigned: 'Rider assigned',
    picked_up: 'Picked up',
    out_for_delivery: 'On the way',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  }
  return labels[status]
}
