import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Search,
  Smartphone,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, PaymentStatusBadge } from '../../components/ui/Badge'
import { StatCard } from '../../components/ui/StatCard'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { Select } from '../../components/ui/Input'
import { paymentMethodLabel } from '../../lib/business'
import { formatCurrency, formatDateTime } from '../../lib/utils'
import type { PaymentStatus } from '../../types'

type PaymentTab = 'all' | 'pending' | 'paid' | 'refund_pending' | 'refunded'

export function AdminPaymentsPage() {
  usePageTitle('Payments')
  const { orders, markPayment } = useData()
  const { toast, confirm } = useFeedback()
  const [searchParams] = useSearchParams()
  const initial = searchParams.get('filter') as PaymentTab | null
  const [tab, setTab] = useState<PaymentTab>(
    initial && ['all', 'pending', 'paid', 'refund_pending', 'refunded'].includes(initial) ? initial : 'all',
  )
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState<'all' | 'cod' | 'upi' | 'razorpay'>('all')

  const sorted = useMemo(
    () => [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders],
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return sorted.filter((order) => {
      if (tab !== 'all' && order.paymentStatus !== tab) return false
      if (method !== 'all' && order.paymentMethod !== method) return false
      if (
        needle &&
        !order.orderNumber.toLowerCase().includes(needle) &&
        !order.customerName.toLowerCase().includes(needle) &&
        !order.customerPhone.includes(needle) &&
        !(order.upiReference ?? '').toLowerCase().includes(needle)
      ) {
        return false
      }
      return true
    })
  }, [sorted, tab, query, method])

  const pendingOrders = orders.filter((order) => order.paymentStatus === 'pending' && order.status !== 'cancelled')
  const pendingAmount = pendingOrders.reduce((sum, order) => sum + order.total, 0)
  const paidAmount = orders.filter((order) => order.paymentStatus === 'paid').reduce((sum, order) => sum + order.total, 0)
  const refundPending = orders.filter((order) => order.paymentStatus === 'refund_pending')
  const refundAmount = refundPending.reduce((sum, order) => sum + order.total, 0)

  const tabs: Array<{ value: PaymentTab; label: string; count: number }> = [
    { value: 'all', label: 'All', count: orders.length },
    { value: 'pending', label: 'Pending', count: orders.filter((order) => order.paymentStatus === 'pending').length },
    { value: 'paid', label: 'Received', count: orders.filter((order) => order.paymentStatus === 'paid').length },
    { value: 'refund_pending', label: 'Refunds due', count: refundPending.length },
    { value: 'refunded', label: 'Refunded', count: orders.filter((order) => order.paymentStatus === 'refunded').length },
  ]

  async function updatePayment(id: string, orderNumber: string, status: PaymentStatus) {
    const target: 'paid' | 'refunded' = status === 'refund_pending' ? 'refunded' : 'paid'
    const ok = await confirm({
      title: target === 'refunded' ? `Mark refund complete for ${orderNumber}?` : `Mark ${orderNumber} as paid?`,
      description:
        target === 'refunded'
          ? 'Confirm the refund was actually paid outside the app. This updates the payment ledger only.'
          : 'Confirm that cash or a gateway payment was actually received before updating the ledger.',
      confirmLabel: target === 'refunded' ? 'Refund completed' : 'Payment received',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await markPayment(id, target)
      toast.success(target === 'refunded' ? 'Refund marked complete.' : 'Payment marked received.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Payment could not be updated.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Payments"
        description="Verify cash collection and Razorpay captures. Legacy manual UPI orders stay visible for reconciliation."
        actions={<Badge tone={pendingOrders.length ? 'amber' : 'green'}>{pendingOrders.length} pending</Badge>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending to collect" value={formatCurrency(pendingAmount)} hint={`${pendingOrders.length} open orders`} icon={<CreditCard className="h-4 w-4" />} tone={pendingAmount ? 'amber' : 'slate'} />
        <StatCard label="Recorded as received" value={formatCurrency(paidAmount)} hint="Across all orders" icon={<CheckCircle2 className="h-4 w-4" />} tone="green" />
        <StatCard label="Refunds due" value={formatCurrency(refundAmount)} hint={`${refundPending.length} cancelled paid orders`} icon={<RefreshCw className="h-4 w-4" />} tone={refundPending.length ? 'red' : 'slate'} />
        <StatCard label="Legacy UPI to verify" value={orders.filter((order) => order.paymentMethod === 'upi' && order.paymentStatus === 'pending').length} hint="Old manual transfers" icon={<Smartphone className="h-4 w-4" />} tone="blue" />
      </div>

      <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-cream p-3.5 text-[11px] leading-relaxed text-muted">
        <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
        Recording a payment only changes the order and payment records. Always verify a legacy UPI reference or cash
        handover outside this app first.
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search order, customer, phone or payment reference"
              label="Search payments"
              className="flex-1"
            />
            <Select
              aria-label="Filter by payment method"
              value={method}
              onChange={(event) => setMethod(event.target.value as 'all' | 'cod' | 'upi' | 'razorpay')}
              className="sm:w-40"
            >
              <option value="all">All methods</option>
              <option value="cod">Cash on delivery</option>
              <option value="upi">Manual UPI (legacy)</option>
              <option value="razorpay">Online (Razorpay)</option>
            </Select>
          </div>
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-cream p-1">
            {tabs.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                  tab === item.value ? 'bg-white text-ink shadow-sm' : 'text-muted'
                }`}
              >
                {item.label}
                <span className={`num rounded-full px-1.5 py-0.5 text-[10px] ${tab === item.value ? 'bg-brand-50 text-brand-800' : 'bg-white text-muted'}`}>{item.count}</span>
              </button>
            ))}
          </div>
        </div>

        {filtered.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-cream/50 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Order</th>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Method</th>
                    <th className="px-4 py-2.5 font-semibold">Amount</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((order) => (
                    <tr key={order.id} className="hover:bg-cream/30">
                      <td className="px-4 py-3">
                        <Link to={`/admin/orders/${order.id}`} className="font-bold text-ink hover:underline">{order.orderNumber}</Link>
                        <p className="mt-0.5 text-[10px] text-muted">{formatDateTime(order.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{order.customerName}</p>
                        <p className="text-[10px] text-muted">{order.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="flex items-center gap-1 text-[11px] text-ink">
                          {order.paymentMethod === 'cod' ? (
                            <Banknote className="h-3.5 w-3.5" />
                          ) : order.paymentMethod === 'razorpay' ? (
                            <CreditCard className="h-3.5 w-3.5" />
                          ) : (
                            <Smartphone className="h-3.5 w-3.5" />
                          )}
                          {paymentMethodLabel(order.paymentMethod, true)}
                        </p>
                        {order.upiReference ? <p className="mt-0.5 truncate text-[9px] text-muted">{order.upiReference}</p> : null}
                        {order.gatewayPaymentId ? <p className="mt-0.5 truncate text-[9px] text-muted">{order.gatewayPaymentId}</p> : null}
                      </td>
                      <td className="num px-4 py-3 font-bold text-ink">{formatCurrency(order.total)}</td>
                      <td className="px-4 py-3"><PaymentStatusBadge status={order.paymentStatus} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          {order.paymentStatus === 'pending' ? (
                            <Button size="sm" variant="soft" onClick={() => void updatePayment(order.id, order.orderNumber, 'paid')}>Mark received</Button>
                          ) : order.paymentStatus === 'refund_pending' ? (
                            <Button size="sm" variant="secondary" onClick={() => void updatePayment(order.id, order.orderNumber, 'refund_pending')}>Refund complete</Button>
                          ) : (
                            <Link to={`/admin/orders/${order.id}`}>
                              <Button size="sm" variant="ghost">Manage <ArrowRight className="h-3.5 w-3.5" /></Button>
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {filtered.map((order) => (
                <div key={order.id} className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link to={`/admin/orders/${order.id}`} className="text-xs font-bold text-ink">{order.orderNumber}</Link>
                      <p className="mt-0.5 text-[10px] text-muted">{order.customerName} · {formatDateTime(order.createdAt)}</p>
                    </div>
                    <p className="num text-sm font-extrabold text-ink">{formatCurrency(order.total)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge status={order.paymentStatus} />
                    <Badge tone="slate">{paymentMethodLabel(order.paymentMethod, true)}</Badge>
                    {order.upiReference ? <span className="text-[9px] text-muted">{order.upiReference}</span> : null}
                    {order.gatewayPaymentId ? <span className="text-[9px] text-muted">{order.gatewayPaymentId}</span> : null}
                  </div>
                  <div className="mt-3 flex gap-2">
                    {order.paymentStatus === 'pending' ? (
                      <Button size="sm" variant="soft" className="flex-1" onClick={() => void updatePayment(order.id, order.orderNumber, 'paid')}>Mark received</Button>
                    ) : order.paymentStatus === 'refund_pending' ? (
                      <Button size="sm" variant="secondary" className="flex-1" onClick={() => void updatePayment(order.id, order.orderNumber, 'refund_pending')}>Refund complete</Button>
                    ) : null}
                    <Link to={`/admin/orders/${order.id}`} className="flex-1">
                      <Button size="sm" variant="secondary" className="w-full">Order details</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No payments match"
              description="Try another status, payment method or search term."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setTab('all'); setMethod('all') }}>Clear filters</Button>}
            />
          </div>
        )}
        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Showing {filtered.length} of {orders.length} order payment records. Cancelled unpaid orders keep their original payment status.
        </div>
      </Card>
    </div>
  )
}
