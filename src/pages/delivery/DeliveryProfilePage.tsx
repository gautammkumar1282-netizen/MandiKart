import { Link, useNavigate } from 'react-router-dom'
import {
  Bike,
  CalendarDays,
  LogOut,
  Phone,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { PAY_MODEL_INFO, calculateEmployeeEarnings } from '../../lib/business'
import { dateInputValue, formatCurrency, formatDate, pluralize } from '../../lib/utils'

export function DeliveryProfilePage() {
  usePageTitle('Delivery profile')
  const { session, logout } = useAuth()
  const { employees, orders, settings, toggleEmployeeDuty } = useData()
  const { toast, confirm } = useFeedback()
  const navigate = useNavigate()
  const rider = employees.find((employee) => employee.id === session?.userId)

  if (!rider) {
    return (
      <EmptyState
        title="Delivery account not found"
        description="This rider account is no longer available. Contact the store owner."
        action={<Button onClick={logout}>Sign out</Button>}
      />
    )
  }

  const activeRider = rider
  const monthStart = new Date()
  monthStart.setDate(1)
  const earnings = calculateEmployeeEarnings(activeRider, orders, dateInputValue(monthStart), dateInputValue(new Date()))
  const activeJobs = orders.filter(
    (order) => order.assignedTo === activeRider.id && ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status),
  ).length

  async function handleDuty() {
    if (activeRider.isOnDuty && activeJobs > 0) {
      const ok = await confirm({
        title: 'Go off duty?',
        description: `You still have ${pluralize(activeJobs, 'active job')}. Off duty only prevents new assignments; finish your current jobs.`,
        confirmLabel: 'Go off duty',
        tone: 'danger',
      })
      if (!ok) return
    }
    try {
      await toggleEmployeeDuty(activeRider.id)
      toast.success(activeRider.isOnDuty ? 'You are now off duty.' : 'You are now on duty.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Duty status could not be updated.')
    }
  }

  async function handleSignOut() {
    const ok = await confirm({
      title: 'Sign out of the delivery workspace?',
      description: 'Your jobs and status stay available in Supabase when you sign in again.',
      confirmLabel: 'Sign out',
    })
    if (!ok) return
    await logout()
    toast.info('Signed out.')
    navigate('/delivery/login', { replace: true })
  }

  const monogram = rider.name.split(' ').map((part) => part[0]).slice(0, 2).join('')

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="Your rider details and pay model are managed by the store owner."
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="bg-brand-900 px-5 py-6 text-white">
              <div className="flex items-center gap-4">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-lime-accent text-lg font-extrabold text-brand-950">
                  {monogram}
                </span>
                <div>
                  <h2 className="text-xl font-extrabold">{rider.name}</h2>
                  <p className="mt-0.5 text-xs text-white/60">Delivery partner · joined {formatDate(rider.joinedAt)}</p>
                  <div className="mt-2">
                    <Badge tone={rider.isOnDuty ? 'green' : 'slate'}>{rider.isOnDuty ? 'On duty' : 'Off duty'}</Badge>
                  </div>
                </div>
              </div>
            </div>
            <div className="divide-y divide-line">
              <div className="flex items-center gap-3 px-4 py-3.5">
                <Phone className="h-4 w-4 text-brand-700" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mobile number</p>
                  <a href={`tel:${rider.phone}`} className="text-xs font-semibold text-ink hover:text-brand-700">{rider.phone}</a>
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3.5">
                <Bike className="h-4 w-4 text-brand-700" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Vehicle</p>
                  <p className="text-xs font-semibold text-ink">{rider.vehicle}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3.5">
                <CalendarDays className="h-4 w-4 text-brand-700" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Account status</p>
                  <p className="text-xs font-semibold text-ink">{rider.isActive ? 'Active' : 'Inactive'}</p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-bold text-ink">Availability</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              On duty: available for new assignments. Off duty: finish current jobs, no new ones.
            </p>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-cream p-3">
              <div>
                <p className="text-xs font-bold text-ink">{rider.isOnDuty ? 'You are on duty' : 'You are off duty'}</p>
                <p className="mt-0.5 text-[10px] text-muted">{activeJobs ? `${pluralize(activeJobs, 'active job')} to finish` : 'No active jobs right now'}</p>
              </div>
              <Button size="sm" variant={rider.isOnDuty ? 'secondary' : 'primary'} onClick={handleDuty} disabled={!rider.isActive}>
                {rider.isOnDuty ? 'Go off duty' : 'Go on duty'}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-bold text-ink">Account controls</h2>
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              Rider details and pay settings can only be changed by
              the store owner in the admin workspace.
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Wallet className="h-4 w-4 text-brand-700" /> This month</h2>
            <p className="num mt-2 text-2xl font-extrabold text-ink">{formatCurrency(earnings.amount)}</p>
            <p className="mt-0.5 text-[11px] text-muted">{pluralize(earnings.deliveredCount, 'delivered job')}</p>
            <div className="mt-3 rounded-xl bg-cream p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{PAY_MODEL_INFO[rider.payModel].label}</p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">{PAY_MODEL_INFO[rider.payModel].description}</p>
            </div>
            <Link to="/delivery/earnings" className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline">Open earnings</Link>
          </Card>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Store className="h-4 w-4 text-brand-700" /> Need help?</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{settings.storeName}</p>
            <p className="mt-1 text-[10px] text-muted">{settings.address}</p>
            <a href={`tel:${settings.phone}`} className="mt-3 block">
              <Button variant="secondary" className="w-full"><Phone className="h-4 w-4" /> Call the store</Button>
            </a>
          </Card>

          <Button variant="ghost" className="w-full text-muted hover:text-tomato" onClick={() => void handleSignOut()}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </aside>
      </div>
    </div>
  )
}
