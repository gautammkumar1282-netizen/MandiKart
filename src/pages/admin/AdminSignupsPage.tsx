import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { StatCard } from '../../components/ui/StatCard'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { LiveBadge } from '../../components/ui/LiveBadge'
import { downloadCsv } from '../../lib/csv'
import { formatCurrency, formatDate, formatDateTime, pluralize } from '../../lib/utils'

type Period = 'all' | '7' | '30'

const periods: Array<{ value: Period; label: string }> = [
  { value: 'all', label: 'All signups' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
]

function offerLink(name: string, phone: string) {
  const text = `Hi ${name.split(' ')[0]}, fresh vegetables from MandiKart are ready today. Reply here for today's list and an offer on your next order.`
  return `https://wa.me/91${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}

export function AdminSignupsPage() {
  usePageTitle('Signups')
  const { customers, orders, isLive } = useData()
  const { toast } = useFeedback()
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [now] = useState(Date.now)

  const rows = useMemo(() => {
    return customers
      .map((customer) => {
        const customerOrders = orders.filter(
          (order) => order.customerId === customer.id && order.status !== 'cancelled',
        )
        const delivered = customerOrders.filter((order) => order.status === 'delivered')
        const lastOrder = [...customerOrders].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )[0]
        return {
          customer,
          orderCount: customerOrders.length,
          spend: delivered.reduce((sum, order) => sum + order.total, 0),
          lastOrder,
        }
      })
      .sort(
        (a, b) =>
          new Date(b.customer.createdAt).getTime() - new Date(a.customer.createdAt).getTime(),
      )
  }, [customers, orders])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const cutoff = period === 'all' ? null : now - Number(period) * 24 * 60 * 60 * 1000
    return rows.filter(({ customer }) => {
      if (cutoff && new Date(customer.createdAt).getTime() < cutoff) return false
      if (!needle) return true
      return (
        customer.name.toLowerCase().includes(needle) ||
        customer.phone.includes(needle) ||
        (customer.email ?? '').toLowerCase().includes(needle)
      )
    })
  }, [rows, query, period, now])

  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  const newThisWeek = rows.filter(
    ({ customer }) => new Date(customer.createdAt).getTime() >= weekAgo,
  ).length
  const withEmail = rows.filter(({ customer }) => Boolean(customer.email)).length
  const withPhone = rows.filter(({ customer }) => Boolean(customer.phone)).length

  function exportCsv() {
    if (!filtered.length) {
      toast.info('There are no signups to export for this filter.')
      return
    }
    const header = [
      'Name',
      'Email',
      'Phone',
      'WhatsApp',
      'Joined',
      'Orders',
      'Delivered spend',
      'Last order',
    ]
    const data = filtered.map(({ customer, orderCount, spend, lastOrder }) => [
      customer.name,
      customer.email ?? '',
      customer.phone,
      customer.phone ? `+91${customer.phone.replace(/\D/g, '')}` : '',
      new Date(customer.createdAt).toISOString(),
      orderCount,
      spend,
      lastOrder ? new Date(lastOrder.createdAt).toISOString() : '',
    ])
    downloadCsv(`mandikart-signups-${new Date().toISOString().slice(0, 10)}.csv`, [
      header,
      ...data,
    ])
    toast.success(`${pluralize(filtered.length, 'signup')} exported.`)
  }

  async function copyList(kind: 'email' | 'phone') {
    const values = filtered
      .map(({ customer }) =>
        kind === 'email' ? customer.email ?? '' : customer.phone ? `+91${customer.phone}` : '',
      )
      .filter(Boolean)
    if (!values.length) {
      toast.info(`No ${kind === 'email' ? 'email addresses' : 'phone numbers'} in this filter.`)
      return
    }
    try {
      await navigator.clipboard.writeText(values.join(kind === 'email' ? ', ' : '\n'))
      toast.success(
        `${pluralize(values.length, kind === 'email' ? 'email' : 'number')} copied. Paste them into your offer message or broadcast tool.`,
      )
    } catch {
      toast.error('The browser blocked clipboard access. Use Export CSV instead.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Growth"
        title="New signups"
        description="Every customer who creates an account, with email and mobile number, ready to export for updates and offers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge live={isLive} />
            <Button onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total signups"
          value={rows.length}
          hint="All customer accounts"
          icon={<UserPlus className="h-4 w-4" />}
        />
        <StatCard
          label="New this week"
          value={newThisWeek}
          hint="Joined in the last 7 days"
          icon={<CalendarDays className="h-4 w-4" />}
          tone="blue"
        />
        <StatCard
          label="Emails on file"
          value={withEmail}
          hint="Ready for email offers"
          icon={<Mail className="h-4 w-4" />}
          tone="green"
        />
        <StatCard
          label="Mobile numbers"
          value={withPhone}
          hint="Ready for WhatsApp offers"
          icon={<Phone className="h-4 w-4" />}
          tone="amber"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search name, email or mobile"
              label="Search signups"
              className="flex-1"
            />
            <div className="flex gap-1 rounded-xl bg-cream p-1">
              {periods.map((entry) => (
                <button
                  key={entry.value}
                  type="button"
                  onClick={() => setPeriod(entry.value)}
                  className={`min-h-8 flex-1 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold sm:flex-none ${
                    period === entry.value ? 'bg-white text-ink shadow-sm' : 'text-muted'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => void copyList('email')}>
              <Copy className="h-3.5 w-3.5" /> Copy emails
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void copyList('phone')}>
              <Copy className="h-3.5 w-3.5" /> Copy numbers
            </Button>
            <p className="text-[10px] text-muted">
              Exports follow the current search and date filter.
            </p>
          </div>
        </div>

        {filtered.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-cream/50 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Email</th>
                    <th className="px-4 py-2.5 font-semibold">Mobile</th>
                    <th className="px-4 py-2.5 font-semibold">Orders</th>
                    <th className="px-4 py-2.5 font-semibold">Last order</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Send offer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map(({ customer, orderCount, spend, lastOrder }) => (
                    <tr key={customer.id} className="hover:bg-cream/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">
                            {customer.name
                              .split(' ')
                              .map((part) => part[0])
                              .slice(0, 2)
                              .join('')}
                          </span>
                          <div>
                            <p className="font-bold text-ink">{customer.name}</p>
                            <p className="text-[10px] text-muted">
                              Joined {formatDate(customer.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {customer.email ? (
                          <a
                            href={`mailto:${customer.email}?subject=An%20offer%20from%20MandiKart`}
                            className="text-[11px] font-semibold text-brand-700 hover:underline"
                          >
                            {customer.email}
                          </a>
                        ) : (
                          <span className="text-[10px] text-muted">No email</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[11px] font-semibold text-ink">+91 {customer.phone}</p>
                        <p className="text-[10px] text-muted">{pluralize(orderCount, 'order')}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="num font-bold text-ink">{formatCurrency(spend)}</p>
                        <p className="text-[10px] text-muted">delivered</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[10px] text-muted">
                          {lastOrder ? formatDateTime(lastOrder.createdAt) : 'No orders yet'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <a
                            href={offerLink(customer.name, customer.phone)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2 text-[10px] font-semibold text-brand-800 hover:border-brand-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </a>
                          <Link
                            to={`/admin/customers?q=${encodeURIComponent(customer.email ?? customer.phone)}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[10px] font-semibold text-muted hover:text-ink"
                          >
                            Record <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {filtered.map(({ customer, orderCount, lastOrder }) => (
                <div key={customer.id} className="p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">
                      {customer.name
                        .split(' ')
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-ink">{customer.name}</p>
                        <Badge tone="slate">{pluralize(orderCount, 'order')}</Badge>
                      </div>
                      <p className="mt-1 truncate text-[10px] text-muted">
                        {customer.email ?? 'No email'}
                      </p>
                      <p className="text-[10px] text-muted">+91 {customer.phone}</p>
                      <p className="mt-1 text-[10px] text-muted">
                        Joined {formatDate(customer.createdAt)}
                        {lastOrder ? ` · last ${formatDate(lastOrder.createdAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <a
                      href={offerLink(customer.name, customer.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-brand-700 px-2 text-[10px] font-bold text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Send WhatsApp offer
                    </a>
                    {customer.email ? (
                      <a
                        href={`mailto:${customer.email}?subject=An%20offer%20from%20MandiKart`}
                        className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-line px-2.5 text-[10px] font-semibold text-ink"
                      >
                        <Mail className="h-3.5 w-3.5" /> Email
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No signups match"
              description="Try another date range or search, or wait for the next customer to register."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('')
                    setPeriod('all')
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          </div>
        )}

        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Showing {filtered.length} of {rows.length} signups. New accounts appear here automatically
          when the live connection is on.
        </div>
      </Card>
    </div>
  )
}
