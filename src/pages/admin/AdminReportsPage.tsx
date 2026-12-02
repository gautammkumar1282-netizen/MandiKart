import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bike,
  Boxes,
  Download,
  IndianRupee,
  ReceiptText,
  ShoppingBasket,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatCard } from '../../components/ui/StatCard'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { Badge } from '../../components/ui/Badge'
import {
  calculateEmployeeEarnings,
  calculateReport,
  calculateSpoilageCost,
} from '../../lib/business'
import { downloadCsv } from '../../lib/csv'
import {
  dateInputValue,
  formatCurrency,
  formatNumber,
  formatShortDate,
  isWithinRange,
  pluralize,
  roundQuantity,
  startOfDay,
} from '../../lib/utils'

export function AdminReportsPage() {
  usePageTitle('Reports')
  const { orders, mandiPurchases, expenses, employees, stockMovements, settings } = useData()
  const { toast } = useFeedback()
  const now = new Date()
  const [from, setFrom] = useState(dateInputValue(new Date(now.getFullYear(), now.getMonth(), 1)))
  const [to, setTo] = useState(dateInputValue(now))
  const [rangeError, setRangeError] = useState<string | null>(null)

  const validRange = Boolean(from && to && new Date(from).getTime() <= new Date(to).getTime())

  const mandiTotal = mandiPurchases
    .filter((purchase) => isWithinRange(purchase.date, from, to))
    .reduce((sum, purchase) => sum + purchase.totalCost, 0)
  const expenseTotal = expenses
    .filter((expense) => isWithinRange(expense.date, from, to))
    .reduce((sum, expense) => sum + expense.amount, 0)
  const spoilageTotal = calculateSpoilageCost(stockMovements, from, to)

  const report = calculateReport(
    orders,
    { mandiPurchases: mandiTotal, expenses: expenseTotal, spoilageCost: spoilageTotal },
    from,
    to,
  )
  const delivered = orders.filter(
    (order) => order.status === 'delivered' && isWithinRange(order.createdAt, from, to),
  )
  const riderPayouts = employees
    .filter((employee) => employee.isActive)
    .reduce(
      (sum, employee) => sum + calculateEmployeeEarnings(employee, orders, from, to).amount,
      0,
    )
  const netAfterRiders = report.netProfit - riderPayouts

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; unitLabel: string; quantity: number; revenue: number; image: string }>()
    delivered.forEach((order) => {
      order.items.forEach((item) => {
        const current = map.get(item.productId)
        if (current) {
          current.quantity += item.quantity
          current.revenue += item.lineTotal
        } else {
          map.set(item.productId, {
            name: item.name,
            unitLabel: item.unitLabel,
            quantity: item.quantity,
            revenue: item.lineTotal,
            image: item.image,
          })
        }
      })
    })
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6)
  }, [delivered])

  const daily = useMemo(() => {
    if (!validRange) return []
    const days: Array<{ date: string; revenue: number; orders: number }> = []
    const cursor = startOfDay(from)
    const end = startOfDay(to)
    while (cursor.getTime() <= end.getTime()) {
      const value = cursor.toISOString()
      const deliveredThatDay = delivered.filter(
        (order) => startOfDay(order.createdAt).getTime() === cursor.getTime(),
      )
      days.push({
        date: value,
        revenue: deliveredThatDay.reduce((sum, order) => sum + order.total, 0),
        orders: deliveredThatDay.length,
      })
      cursor.setDate(cursor.getDate() + 1)
    }
    return days.slice(-14)
  }, [delivered, from, to, validRange])
  const maxDaily = Math.max(1, ...daily.map((day) => day.revenue))

  const codTotal = delivered.filter((order) => order.paymentMethod === 'cod').reduce((sum, order) => sum + order.total, 0)
  const onlineTotal = delivered
    .filter((order) => order.paymentMethod === 'upi' || order.paymentMethod === 'razorpay')
    .reduce((sum, order) => sum + order.total, 0)
  const paymentTotal = Math.max(1, codTotal + onlineTotal)

  function setPreset(preset: 'today' | 'week' | 'month') {
    const today = new Date()
    if (preset === 'today') {
      setFrom(dateInputValue(today))
      setTo(dateInputValue(today))
    } else if (preset === 'week') {
      const start = new Date(today)
      start.setDate(start.getDate() - 6)
      setFrom(dateInputValue(start))
      setTo(dateInputValue(today))
    } else {
      setFrom(dateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)))
      setTo(dateInputValue(today))
    }
    setRangeError(null)
  }

  function handleFrom(value: string) {
    setFrom(value)
    if (to && new Date(value).getTime() > new Date(to).getTime()) setRangeError('The start date cannot be after the end date.')
    else setRangeError(null)
  }

  function handleTo(value: string) {
    setTo(value)
    if (from && new Date(value).getTime() < new Date(from).getTime()) setRangeError('The end date cannot be before the start date.')
    else setRangeError(null)
  }

  function exportReport() {
    if (!validRange) {
      toast.error('Choose a valid date range before exporting.')
      return
    }
    const rows: Array<Array<string | number>> = [
      ['MandiKart report', `${from} to ${to}`],
      [],
      ['Metric', 'Value'],
      ['Delivered orders', report.ordersDelivered],
      ['Gross sales', report.grossSales],
      ['Product sales', report.productSales],
      ['Delivery fees', report.deliveryFees],
      ['Estimated COGS', report.cogs],
      ['Gross profit', report.grossProfit],
      ['Mandi purchases (cash outflow)', report.mandiPurchases],
      ['Recorded expenses', report.expenses],
      ['Spoilage cost', report.spoilageCost],
      ['Net profit', report.netProfit],
      ['Rider payouts (calculated)', riderPayouts],
      ['After rider payouts', netAfterRiders],
      ['Average order value', report.averageOrderValue],
      ['Costs incomplete', report.costsIncomplete ? 'yes' : 'no'],
      ['Orders missing cost', report.ordersMissingCost],
      [],
      ['Top product', 'Quantity', 'Unit', 'Revenue'],
      ...topProducts.map((product) => [product.name, product.quantity, product.unitLabel, product.revenue]),
      [],
      ['Day', 'Delivered orders', 'Revenue'],
      ...daily.map((day) => [day.date.slice(0, 10), day.orders, day.revenue]),
      [],
      ['Note', 'COGS is calculated from weighted-average purchase cost at the time of sale. Mandi purchases are inventory, not an expense, and are not subtracted from profit.'],
    ]
    downloadCsv(`mandikart-report-${from}-to-${to}.csv`, rows)
    toast.success('Report CSV downloaded.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Reports"
        description="Gross sales, estimated cost of goods sold, and profit from delivered orders. Mandi purchases are inventory, not profit."
        actions={<Button variant="secondary" onClick={exportReport}><Download className="h-4 w-4" /> Export CSV</Button>}
      />

      <Card className="mb-5 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <Input label="From" type="date" value={from} max={to || undefined} onChange={(event) => handleFrom(event.target.value)} />
            <Input label="To" type="date" value={to} min={from || undefined} max={dateInputValue()} onChange={(event) => handleTo(event.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-cream p-1">
            <Button variant="ghost" size="sm" onClick={() => setPreset('today')}>Today</Button>
            <Button variant="ghost" size="sm" onClick={() => setPreset('week')}>7 days</Button>
            <Button variant="ghost" size="sm" onClick={() => setPreset('month')}>This month</Button>
          </div>
          <Badge tone="slate">{report.ordersDelivered} delivered orders</Badge>
        </div>
        {rangeError ? <Notice tone="warning" className="mt-3">{rangeError}</Notice> : null}
        {report.costsIncomplete ? (
          <Notice tone="warning" className="mt-3">
            COGS is an estimate: {pluralize(report.ordersMissingCost, 'delivered order')} in this range
            {report.ordersMissingCost === 1 ? ' has' : ' have'} no recorded purchase cost. Record mandi
            purchases to make profit figures accurate.
          </Notice>
        ) : null}
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Gross sales"
          value={formatCurrency(report.grossSales)}
          hint={`${formatCurrency(report.productSales)} produce + ${formatCurrency(report.deliveryFees)} delivery`}
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <StatCard
          label="Gross profit"
          value={formatCurrency(report.grossProfit)}
          hint={`After ${formatCurrency(report.cogs)} estimated COGS`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={report.grossProfit >= 0 ? 'green' : 'red'}
        />
        <StatCard
          label="Net profit"
          value={formatCurrency(report.netProfit)}
          hint="After COGS, expenses and spoilage"
          icon={<Wallet className="h-4 w-4" />}
          tone={report.netProfit >= 0 ? 'green' : 'red'}
        />
        <StatCard
          label="Order value"
          value={formatCurrency(report.averageOrderValue)}
          hint={`${report.ordersDelivered} delivered orders, ${formatNumber(report.unitsSold)} units`}
          icon={<ShoppingBasket className="h-4 w-4" />}
          tone="blue"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><BarChart3 className="h-4 w-4 text-brand-700" /> Daily delivered revenue</h2>
              <p className="mt-1 text-[11px] text-muted">Last {daily.length} days in the selected range, based on order date.</p>
            </div>
            <Badge tone="slate">Peak {formatCurrency(maxDaily)}</Badge>
          </div>
          {daily.length && daily.some((day) => day.revenue > 0) ? (
            <div className="mt-6 flex h-48 items-end gap-1.5 sm:gap-2">
              {daily.map((day) => (
                <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-md bg-brand-600/85 hover:bg-brand-700"
                      style={{ height: `${Math.max(day.revenue ? 8 : 3, (day.revenue / maxDaily) * 100)}%` }}
                      title={`${formatShortDate(day.date)}: ${formatCurrency(day.revenue)} from ${pluralize(day.orders, 'order')}`}
                    />
                  </div>
                  <span className="hidden text-[9px] font-semibold text-muted sm:block">{formatShortDate(day.date)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 flex h-48 flex-col items-center justify-center rounded-xl bg-cream/50 text-center">
              <ReceiptText className="h-6 w-6 text-muted" />
              <p className="mt-2 text-xs font-semibold text-ink">No delivered orders in this range</p>
              <p className="mt-0.5 text-[10px] text-muted">Revenue appears only after a rider completes delivery.</p>
            </div>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Cash collected</p>
              <p className="num mt-1 text-sm font-bold text-ink">{formatCurrency(codTotal)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Online recorded</p>
              <p className="num mt-1 text-sm font-bold text-ink">{formatCurrency(onlineTotal)}</p>
            </div>
            <div className="col-span-2 flex h-2 overflow-hidden rounded-full bg-cream">
              <div className="h-full bg-brand-600" style={{ width: `${(codTotal / paymentTotal) * 100}%` }} title="Cash" />
              <div className="h-full bg-sky-500" style={{ width: `${(onlineTotal / paymentTotal) * 100}%` }} title="Online" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-ink">Profit bridge</h2>
          <p className="mt-1 text-[11px] text-muted">A transparent estimate, not an accounting statement.</p>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><ArrowUpRight className="h-3.5 w-3.5 text-brand-700" /> Gross sales</span>
              <span className="num font-bold text-ink">{formatCurrency(report.grossSales)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><ArrowDownRight className="h-3.5 w-3.5 text-tomato" /> Estimated COGS</span>
              <span className="num font-bold text-tomato">- {formatCurrency(report.cogs)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
              <span className="font-bold text-ink">Gross profit</span>
              <span className="num font-extrabold text-ink">{formatCurrency(report.grossProfit)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><ArrowDownRight className="h-3.5 w-3.5 text-tomato" /> Store expenses</span>
              <span className="num font-bold text-tomato">- {formatCurrency(report.expenses)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><ArrowDownRight className="h-3.5 w-3.5 text-tomato" /> Spoilage</span>
              <span className="num font-bold text-tomato">- {formatCurrency(report.spoilageCost)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
              <span className="font-bold text-ink">Net profit</span>
              <span className="num font-extrabold text-ink">{formatCurrency(report.netProfit)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><Bike className="h-3.5 w-3.5 text-amber-600" /> Rider payouts</span>
              <span className="num font-bold text-amber-700">- {formatCurrency(riderPayouts)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 p-3">
              <span className="text-xs font-bold text-brand-950">After rider payouts</span>
              <span className="num text-base font-extrabold text-brand-900">{formatCurrency(netAfterRiders)}</span>
            </div>
          </div>
          <Notice tone="warning" className="mt-4">
            Rider pay is calculated from each configured pay model. Fixed-salary riders count at their
            full monthly rate; no salary is automatically posted as an expense.
          </Notice>
          <LinkExpenses />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-ink">Top products</h2>
              <p className="mt-0.5 text-[11px] text-muted">By revenue from delivered orders.</p>
            </div>
            <Badge tone="slate">{topProducts.length} shown</Badge>
          </div>
          {topProducts.length ? (
            <div className="divide-y divide-line">
              {topProducts.map((product, index) => (
                <div key={product.name} className="flex items-center gap-3 px-4 py-3">
                  <span className="num w-5 text-[10px] font-bold text-muted">{index + 1}</span>
                  <img src={product.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{product.name}</p>
                    <p className="text-[10px] text-muted">{roundQuantity(product.quantity)} {product.unitLabel} sold</p>
                  </div>
                  <p className="num text-xs font-bold text-ink">{formatCurrency(product.revenue)}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 text-[11px] text-muted">No delivered product sales in this range.</div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Wallet className="h-4 w-4 text-brand-700" /> Cost detail</h2>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between gap-2"><dt className="text-muted">Estimated COGS</dt><dd className="num font-semibold text-ink">{formatCurrency(report.cogs)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Mandi purchases (cash)</dt><dd className="num font-semibold text-ink">{formatCurrency(report.mandiPurchases)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Recorded expenses</dt><dd className="num font-semibold text-ink">{formatCurrency(report.expenses)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Spoilage cost</dt><dd className="num font-semibold text-ink">{formatCurrency(report.spoilageCost)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Rider payouts (calc.)</dt><dd className="num font-semibold text-ink">{formatCurrency(riderPayouts)}</dd></div>
            <div className="flex justify-between gap-2 border-t border-line pt-3"><dt className="font-bold text-ink">Expenses + spoilage + riders</dt><dd className="num font-extrabold text-ink">{formatCurrency(report.expenses + report.spoilageCost + riderPayouts)}</dd></div>
          </dl>
          <div className="mt-4 rounded-xl bg-cream p-3 text-[10px] leading-relaxed text-muted">
            <p className="font-bold text-ink">How costs are valued</p>
            <p className="mt-1">COGS uses the weighted-average purchase cost snapshotted when each order was placed. Mandi purchases are inventory purchases and are not subtracted from profit a second time.</p>
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-cream p-3 text-[10px] leading-relaxed text-muted">
            <Boxes className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
            <div>
              <p className="font-bold text-ink">{settings.storeName}</p>
              <p>{settings.city} - {settings.deliveryRadiusKm} km delivery radius</p>
              <p>{formatCurrency(settings.deliveryFee)} fee below {formatCurrency(settings.freeDeliveryThreshold)}</p>
            </div>
          </div>
          <p className="mt-3 text-[9px] leading-relaxed text-muted">
            Reports count delivered orders by order date. Gateway settlements and accounting are
            reconciled outside this report.
          </p>
        </Card>
      </div>
    </div>
  )
}

function LinkExpenses() {
  return (
    <Link to="/admin/expenses" className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-brand-700 hover:underline">
      Review recorded expenses
    </Link>
  )
}
