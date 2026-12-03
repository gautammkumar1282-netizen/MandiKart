import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  UserRound,
  Users,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { StatCard } from '../../components/ui/StatCard'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge'
import { formatCurrency, formatDate, formatDateTime, pluralize } from '../../lib/utils'
import type { Customer } from '../../types'

export function AdminCustomersPage() {
  usePageTitle('Customers')
  const { customers, orders, addresses } = useData()
  const [searchParams] = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [selected, setSelected] = useState<Customer | null>(null)

  const stats = useMemo(() => {
    return customers.map((customer) => {
      const customerOrders = orders.filter((order) => order.customerId === customer.id && order.status !== 'cancelled')
      const delivered = customerOrders.filter((order) => order.status === 'delivered')
      const spend = delivered.reduce((sum, order) => sum + order.total, 0)
      const lastOrder = [...customerOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
      return {
        customer,
        orderCount: customerOrders.length,
        deliveredCount: delivered.length,
        spend,
        lastOrder,
        addressCount: addresses.filter((address) => address.customerId === customer.id).length,
      }
    })
  }, [customers, orders, addresses])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return stats
      .filter(({ customer }) => {
        if (!needle) return true
        return (
          customer.name.toLowerCase().includes(needle) ||
          customer.phone.includes(needle) ||
          (customer.email ?? '').toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => b.spend - a.spend || a.customer.name.localeCompare(b.customer.name))
  }, [stats, query])

  const totalSpend = stats.reduce((sum, entry) => sum + entry.spend, 0)
  const repeatCustomers = stats.filter((entry) => entry.deliveredCount >= 2).length
  const activeCustomers = customers.filter((customer) => customer.isActive).length
  const selectedStats = selected ? stats.find((entry) => entry.customer.id === selected.id) : null
  const selectedOrders = selected
    ? [...orders].filter((order) => order.customerId === selected.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : []
  const selectedAddresses = selected ? addresses.filter((address) => address.customerId === selected.id) : []

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Customers"
        description="Customer accounts and order history. Open a record to see saved addresses and past orders."
        actions={<Badge tone="slate">{customers.length} accounts</Badge>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Customer accounts" value={customers.length} hint={`${activeCustomers} active`} icon={<Users className="h-4 w-4" />} />
        <StatCard label="With orders" value={stats.filter((entry) => entry.orderCount > 0).length} hint="At least one non-cancelled order" icon={<ShoppingBag className="h-4 w-4" />} tone="blue" />
        <StatCard label="Repeat customers" value={repeatCustomers} hint="Two or more delivered orders" icon={<ArrowRight className="h-4 w-4" />} tone="amber" />
        <StatCard label="Delivered spend" value={formatCurrency(totalSpend)} hint="All completed orders" icon={<UserRound className="h-4 w-4" />} tone="green" />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, phone or email"
            label="Search customers"
            className="flex-1"
          />
          {query ? (
            <Button variant="ghost" size="sm" onClick={() => setQuery('')}>Clear search</Button>
          ) : null}
        </div>

        {filtered.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-cream/50 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Contact</th>
                    <th className="px-4 py-2.5 font-semibold">Orders</th>
                    <th className="px-4 py-2.5 font-semibold">Delivered spend</th>
                    <th className="px-4 py-2.5 font-semibold">Last order</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Record</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map(({ customer, orderCount, spend, lastOrder, addressCount }) => (
                    <tr key={customer.id} className="hover:bg-cream/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">
                            {customer.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                          </span>
                          <div>
                            <p className="font-bold text-ink">{customer.name}</p>
                            <p className="text-[10px] text-muted">Since {formatDate(customer.createdAt)} · {pluralize(addressCount, 'address', 'addresses')}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[11px] font-semibold text-ink">{customer.phone}</p>
                        <p className="text-[10px] text-muted">{customer.email ?? 'No email'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="num font-bold text-ink">{orderCount}</p>
                        <p className="text-[10px] text-muted">Non-cancelled</p>
                      </td>
                      <td className="num px-4 py-3 font-bold text-ink">{formatCurrency(spend)}</td>
                      <td className="px-4 py-3">
                        <p className="text-[10px] text-muted">{lastOrder ? formatDateTime(lastOrder.createdAt) : 'No orders yet'}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="secondary" onClick={() => setSelected(customer)}>View</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {filtered.map(({ customer, orderCount, spend, lastOrder }) => (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => setSelected(customer)}
                  className="flex w-full items-start gap-3 p-3.5 text-left hover:bg-cream/40"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">
                    {customer.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold text-ink">{customer.name}</span>
                      {!customer.isActive ? <Badge tone="slate">Inactive</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-muted">{customer.phone} · {customer.email ?? 'No email'}</span>
                    <span className="mt-1 block text-[10px] text-muted">
                      {pluralize(orderCount, 'order')} · {formatCurrency(spend)} delivered
                      {lastOrder ? ` · last ${formatDate(lastOrder.createdAt)}` : ''}
                    </span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted" />
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No customers match"
              description="Try a different name or phone number."
              action={<Button variant="secondary" onClick={() => setQuery('')}>Clear search</Button>}
            />
          </div>
        )}
        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Showing {filtered.length} of {customers.length} customer records. Customer self-registration is handled from the storefront.
        </div>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? 'Customer record'}
        description={selected ? `Customer since ${formatDate(selected.createdAt)}` : undefined}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            {selected ? (
              <Link to={`/admin/orders?q=${selected.phone}`}>
                <Button>View orders <ArrowRight className="h-4 w-4" /></Button>
              </Link>
            ) : null}
          </div>
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-cream p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Delivered spend</p>
                <p className="num mt-1 text-base font-extrabold text-ink">{formatCurrency(selectedStats?.spend ?? 0)}</p>
              </div>
              <div className="rounded-xl bg-cream p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Orders</p>
                <p className="num mt-1 text-base font-extrabold text-ink">{selectedOrders.length}</p>
              </div>
              <div className="rounded-xl bg-cream p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Account</p>
                <p className="mt-1"><Badge tone={selected.isActive ? 'green' : 'slate'}>{selected.isActive ? 'Active' : 'Inactive'}</Badge></p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <a href={`tel:${selected.phone}`} className="flex items-center gap-2 rounded-xl border border-line p-3 text-xs font-semibold text-ink hover:border-brand-300">
                <Phone className="h-4 w-4 text-brand-700" /> {selected.phone}
              </a>
              <div className="flex items-center gap-2 rounded-xl border border-line p-3 text-xs text-muted">
                <UserRound className="h-4 w-4 text-brand-700" /> {selected.email ?? 'No email on file'}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-ink">Saved addresses</h3>
              {selectedAddresses.length ? (
                <div className="mt-2 space-y-2">
                  {selectedAddresses.map((address) => (
                    <div key={address.id} className="rounded-xl border border-line p-3">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-brand-700" />
                        <p className="text-[11px] font-bold text-ink">{address.label}</p>
                        {address.isDefault ? <Badge tone="green">Default</Badge> : null}
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted">
                        {address.line1}{address.line2 ? `, ${address.line2}` : ''}{address.landmark ? `, ${address.landmark}` : ''}, {address.city} — {address.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-xl bg-cream p-3 text-[11px] text-muted">No saved addresses.</p>
              )}
            </div>

            <div>
              <h3 className="text-xs font-bold text-ink">Recent orders</h3>
              {selectedOrders.length ? (
                <div className="mt-2 divide-y divide-line rounded-xl border border-line">
                  {selectedOrders.slice(0, 5).map((order) => (
                    <Link key={order.id} to={`/admin/orders/${order.id}`} className="flex items-center gap-2 p-3 hover:bg-cream/40">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-ink">{order.orderNumber}</p>
                        <p className="mt-0.5 text-[9px] text-muted">{formatDateTime(order.createdAt)}</p>
                      </div>
                      <OrderStatusBadge status={order.status} />
                      <PaymentStatusBadge status={order.paymentStatus} />
                      <p className="num text-[11px] font-bold text-ink">{formatCurrency(order.total)}</p>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-xl bg-cream p-3 text-[11px] text-muted">No orders yet.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
