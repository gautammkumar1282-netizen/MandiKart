import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ReceiptText, ShoppingBasket } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { usePageTitle } from '../../hooks/usePageTitle'
import { OrderCard } from '../../components/customer/OrderCard'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'

type OrderTab = 'active' | 'completed' | 'cancelled'

export function OrdersPage() {
  usePageTitle('My orders')
  const { session } = useAuth()
  const { orders } = useData()
  const [tab, setTab] = useState<OrderTab>('active')

  const customerOrders = useMemo(
    () =>
      orders
        .filter((order) => order.customerId === session?.userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders, session?.userId],
  )

  const active = customerOrders.filter((order) =>
    ['placed', 'confirmed', 'packed', 'assigned', 'picked_up', 'out_for_delivery'].includes(order.status),
  )
  const completed = customerOrders.filter((order) => order.status === 'delivered')
  const cancelled = customerOrders.filter((order) => order.status === 'cancelled')
  const shown = tab === 'active' ? active : tab === 'completed' ? completed : cancelled

  return (
    <div className="page-container py-6 sm:py-8">
      <PageHeader
        eyebrow="Your account"
        title="My orders"
        description="Follow active deliveries, revisit past baskets and check payment records."
      />

      <Tabs
        items={[
          { value: 'active', label: 'Active', count: active.length },
          { value: 'completed', label: 'Completed', count: completed.length },
          { value: 'cancelled', label: 'Cancelled', count: cancelled.length },
        ]}
        value={tab}
        onChange={setTab}
        label="Order status"
        className="mb-5 max-w-md"
      />

      {shown.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<ReceiptText className="h-6 w-6" />}
          title={
            tab === 'active'
              ? 'No deliveries in progress'
              : tab === 'completed'
                ? 'No completed orders yet'
                : 'No cancelled orders'
          }
          description={
            tab === 'active'
              ? 'When you place an order, its live status will appear here.'
              : 'Once an order is delivered or cancelled, it will be kept in this list.'
          }
          action={
            <Link to="/products">
              <Button><ShoppingBasket className="h-4 w-4" /> Shop products</Button>
            </Link>
          }
        />
      )}

      <p className="mt-6 rounded-xl border border-dashed border-line bg-cream/60 p-3 text-center text-[10px] leading-relaxed text-muted">
        Orders shown here are synced with Supabase. Status changes only happen when
        the store team or rider takes an action, not from a background simulation.
      </p>
    </div>
  )
}
