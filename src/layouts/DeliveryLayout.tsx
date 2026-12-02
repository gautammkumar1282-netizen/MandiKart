import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bike,
  ClipboardList,
  History,
  LogOut,
  Phone,
  UserRound,
  Wallet,
} from 'lucide-react'
import { Logo } from '../components/ui/Logo'
import { InstallPrompt } from '../components/customer/InstallPrompt'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useFeedback } from '../components/ui/Feedback'
import { useRouteScroll } from '../hooks/useRouteScroll'
import { cn } from '../lib/utils'
import type { ComponentType } from 'react'

const navItems: Array<{ label: string; to: string; icon: ComponentType<{ className?: string }>; end?: boolean }> = [
  { label: 'Assigned orders', to: '/delivery/orders', icon: ClipboardList, end: true },
  { label: 'History', to: '/delivery/history', icon: History },
  { label: 'Earnings', to: '/delivery/earnings', icon: Wallet },
  { label: 'Profile', to: '/delivery/profile', icon: UserRound },
]

export function DeliveryLayout() {
  useRouteScroll()
  const { session, logout } = useAuth()
  const { employees, settings, orders, toggleEmployeeDuty } = useData()
  const { toast, confirm } = useFeedback()
  const navigate = useNavigate()
  const [switching, setSwitching] = useState(false)

  const rider = employees.find((employee) => employee.id === session?.userId)
  const activeJobs = orders.filter(
    (order) =>
      order.assignedTo === session?.userId &&
      ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status),
  ).length

  async function handleDutyToggle() {
    if (!rider) return
    if (rider.isOnDuty && activeJobs > 0) {
      const ok = await confirm({
        title: 'Go off duty with active jobs?',
        description: `You still have ${activeJobs} active ${activeJobs === 1 ? 'delivery' : 'deliveries'}. Going off duty only stops new assignments; finish your current jobs.`,
        confirmLabel: 'Go off duty',
        tone: 'danger',
      })
      if (!ok) return
    }
    setSwitching(true)
    try {
      await toggleEmployeeDuty(rider.id)
      toast.success(rider.isOnDuty ? 'You are now off duty.' : 'You are now on duty.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Duty status could not be updated.')
    } finally {
      setSwitching(false)
    }
  }

  async function handleLogout() {
    const ok = await confirm({
      title: 'Sign out of delivery workspace?',
      description: 'Your active jobs stay available in Supabase when you sign in again.',
      confirmLabel: 'Sign out',
    })
    if (!ok) return
    await logout()
    toast.info('Signed out.')
    navigate('/delivery/login', { replace: true })
  }

  const riderName = rider?.name ?? session?.name ?? 'Delivery partner'

  return (
    <div className="min-h-screen bg-[#f7f6f1]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] flex-col bg-brand-950 lg:flex">
        <div className="px-5 py-5">
          <Logo to="/delivery/orders" onDark subtitle="Rider app" />
        </div>
        <div className="mx-4 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-accent text-xs font-extrabold text-brand-950">
              {riderName.split(' ').map((part) => part[0]).slice(0, 2).join('')}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{riderName}</p>
              <p className="text-[10px] text-white/50">Delivery workspace</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2 py-1.5">
            <span className="text-[10px] font-semibold text-white/70">{rider?.isOnDuty ? 'On duty' : 'Off duty'}</span>
            <span className={`h-2 w-2 rounded-full ${rider?.isOnDuty ? 'bg-lime-accent' : 'bg-white/30'}`} />
          </div>
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3" aria-label="Delivery navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-3 text-[13px] font-semibold transition',
                  isActive ? 'bg-white text-brand-950 shadow-sm' : 'text-white/65 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.to === '/delivery/orders' && activeJobs ? (
                <span className="num ml-auto rounded-full bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">{activeJobs}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 border-t border-white/10 p-4">
          <a href={`tel:${settings.phone}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white">
            <Phone className="h-3.5 w-3.5" /> Call the store
          </a>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold text-white/55 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-[236px]">
        <header className="sticky top-0 z-30 border-b border-line bg-[#f7f6f1]/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="lg:hidden"><Logo to="/delivery/orders" compact /></div>
            <div className="min-w-0 flex-1">
              <p className="hidden truncate text-[10px] font-bold uppercase tracking-[0.14em] text-muted sm:block">Welcome back</p>
              <p className="truncate text-sm font-bold text-ink">{riderName}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(rider?.isOnDuty)}
              onClick={() => void handleDutyToggle()}
              disabled={!rider || switching}
              className="flex items-center gap-2 rounded-xl border border-line bg-white px-2.5 py-2 shadow-sm transition hover:border-brand-300 disabled:opacity-60"
              title="Toggle duty status"
            >
              <span className={`relative h-5 w-9 rounded-full transition ${rider?.isOnDuty ? 'bg-brand-600' : 'bg-slate-300'}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${rider?.isOnDuty ? 'left-[18px]' : 'left-0.5'}`} />
              </span>
              <span className="text-[11px] font-bold text-ink">{rider?.isOnDuty ? 'On duty' : 'Off duty'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl px-4 pb-28 py-6 sm:px-6 lg:px-8 lg:pb-10 lg:py-8">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Delivery navigation">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center gap-1 py-2.5 text-[9px] font-bold transition',
                  isActive ? 'text-brand-800' : 'text-muted',
                )
              }
            >
              <item.icon className="h-5 w-5" />
              {item.to === '/delivery/orders' && activeJobs ? (
                <span className="num absolute right-[22%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-tomato px-1 text-[9px] text-white">{activeJobs}</span>
              ) : null}
              <span className="max-w-full truncate px-1">{item.label.replace('Assigned ', '')}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <a
        href={`tel:${settings.phone}`}
        className="fixed bottom-24 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-brand-700 text-white shadow-lift lg:hidden"
        aria-label="Call the store"
      >
        <Phone className="h-5 w-5" />
      </a>

      <InstallPrompt
        appName="MandiKart Rider"
        description="Install the rider app for assigned jobs, live location and handoff OTPs."
        dismissKey="sabzi.install-prompt-rider-dismissed.v1"
        raised
      />

      <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 hidden -translate-x-1/2 lg:block">
        <span className="flex items-center gap-1.5 rounded-full border border-line bg-white/90 px-3 py-1 text-[10px] text-muted shadow-sm">
          <Bike className="h-3 w-3" /> Delivery workspace · GPS sharing available
        </span>
      </div>
    </div>
  )
}
