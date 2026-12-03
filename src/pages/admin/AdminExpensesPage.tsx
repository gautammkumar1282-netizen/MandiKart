import { useState, type FormEvent } from 'react'
import { CalendarDays, Plus, ReceiptText, Search, Trash2, Wallet } from 'lucide-react'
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
import { Modal } from '../../components/ui/Modal'
import { Input, Select } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { LiveBadge } from '../../components/ui/LiveBadge'
import { dateInputValue, formatCurrency, formatDate, isWithinRange, pluralize } from '../../lib/utils'
import type { ExpenseCategory, ExpenseInput } from '../../types'

const categories: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'transport', label: 'Transport' },
  { value: 'packaging', label: 'Packaging' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'other', label: 'Other' },
]

const categoryLabels = Object.fromEntries(categories.map((category) => [category.value, category.label])) as Record<ExpenseCategory, string>

export function AdminExpensesPage() {
  usePageTitle('Expenses')
  const { expenses, saveExpense, deleteExpense, isLive } = useData()
  const { toast, confirm } = useFeedback()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<'all' | ExpenseCategory>('all')
  const [period, setPeriod] = useState<'all' | 'month' | 'today'>('all')
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(dateInputValue())
  const [formCategory, setFormCategory] = useState<ExpenseCategory>('transport')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)

  const now = new Date()
  const monthFrom = dateInputValue(new Date(now.getFullYear(), now.getMonth(), 1))
  const monthTo = dateInputValue(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  const today = dateInputValue(now)
  const monthExpenses = expenses.filter((expense) => isWithinRange(expense.date, monthFrom, monthTo))
  const monthTotal = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0)
  const todayTotal = expenses.filter((expense) => expense.date === today).reduce((sum, expense) => sum + expense.amount, 0)

  const breakdown = categories.map((entry) => ({
    ...entry,
    total: monthExpenses.filter((expense) => expense.category === entry.value).reduce((sum, expense) => sum + expense.amount, 0),
  })).sort((a, b) => b.total - a.total)
  const maxCategory = Math.max(1, ...breakdown.map((entry) => entry.total))

  const needle = query.trim().toLowerCase()
  const filtered = [...expenses]
    .filter((expense) => {
      if (category !== 'all' && expense.category !== category) return false
      if (period === 'month' && !isWithinRange(expense.date, monthFrom, monthTo)) return false
      if (period === 'today' && expense.date !== today) return false
      if (needle && !expense.description.toLowerCase().includes(needle) && !categoryLabels[expense.category].toLowerCase().includes(needle)) return false
      return true
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  function reset() {
    setDate(dateInputValue())
    setFormCategory('transport')
    setDescription('')
    setAmount('')
    setError(null)
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!date) {
      setError('Choose the expense date.')
      return
    }
    if (!description.trim()) {
      setError('Add a short description.')
      return
    }
    if (!amount || Number(amount) <= 0) {
      setError('Enter an amount greater than zero.')
      return
    }
    const input: ExpenseInput = {
      date,
      category: formCategory,
      description: description.trim(),
      amount: Number(amount),
    }
    try {
      await saveExpense(input)
      toast.success('Expense recorded.')
      setOpen(false)
      reset()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The expense could not be saved.')
    }
  }

  async function handleDelete(id: string, descriptionText: string) {
    const ok = await confirm({
      title: 'Delete this expense?',
      description: `"${descriptionText}" will be removed from the expense ledger. This cannot be undone.`,
      confirmLabel: 'Delete expense',
      tone: 'danger',
    })
    if (!ok) return
    await deleteExpense(id)
    toast.info('Expense deleted.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Store expenses"
        description="Track packaging, salaries, rent and other running costs. Mandi purchases are recorded separately. Changes sync live across devices."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge live={isLive} />
            <Button onClick={() => { reset(); setOpen(true) }}><Plus className="h-4 w-4" /> Add expense</Button>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="This month" value={formatCurrency(monthTotal)} hint={pluralize(monthExpenses.length, 'expense')} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Today" value={formatCurrency(todayTotal)} hint="Expenses dated today" icon={<CalendarDays className="h-4 w-4" />} tone="blue" />
        <StatCard label="Largest category" value={breakdown[0]?.total ? categoryLabels[breakdown[0].value] : 'None'} hint={breakdown[0]?.total ? formatCurrency(breakdown[0].total) : 'No expenses this month'} icon={<ReceiptText className="h-4 w-4" />} tone="amber" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr] xl:items-start">
        <Card>
          <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <SearchInput value={query} onChange={setQuery} placeholder="Search description or category" label="Search expenses" className="flex-1" />
              <Select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value as 'all' | ExpenseCategory)} className="sm:w-40">
                <option value="all">All categories</option>
                {categories.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
              </Select>
            </div>
            <div className="flex gap-1 rounded-xl bg-cream p-1">
              {([
                ['all', 'All time'],
                ['month', 'This month'],
                ['today', 'Today'],
              ] as Array<['all' | 'month' | 'today', string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPeriod(value)}
                  className={`min-h-8 flex-1 rounded-lg px-2 text-[11px] font-semibold ${period === value ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length ? (
            <div className="divide-y divide-line">
              {filtered.map((expense) => (
                <div key={expense.id} className="flex items-start gap-3 p-3.5 sm:px-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                    <ReceiptText className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-ink">{expense.description}</p>
                      <Badge tone="slate">{categoryLabels[expense.category]}</Badge>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                      <CalendarDays className="h-3 w-3" /> {formatDate(expense.date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num text-sm font-bold text-ink">{formatCurrency(expense.amount)}</p>
                    <button type="button" onClick={() => void handleDelete(expense.id, expense.description)} className="mt-1 inline-flex items-center gap-1 text-[9px] font-semibold text-muted hover:text-tomato">
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No expenses match"
                description="Try another period or category, or add a new expense."
                action={<Button variant="secondary" onClick={() => { setQuery(''); setCategory('all'); setPeriod('all') }}>Clear filters</Button>}
              />
            </div>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
            Showing {filtered.length} of {expenses.length} expense records.
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-ink">This month by category</h2>
          <p className="mt-1 text-[11px] text-muted">Running costs, excluding mandi procurement.</p>
          <div className="mt-4 space-y-3">
            {breakdown.map((entry) => (
              <div key={entry.value}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-semibold text-ink">{entry.label}</span>
                  <span className="num font-bold text-muted">{formatCurrency(entry.total)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-cream">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(entry.total ? 4 : 0, (entry.total / maxCategory) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs">
            <span className="font-bold text-ink">Month total</span>
            <span className="num text-base font-extrabold text-ink">{formatCurrency(monthTotal)}</span>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Salaries entered here are manual records. Rider earnings are calculated separately in Reports
            from their configured pay model and completed deliveries.
          </p>
        </Card>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a store expense"
        description="Record a cost that has already been paid. This updates the store expense ledger."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="expense-form">Save expense</Button>
          </div>
        }
      >
        <form id="expense-form" onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Expense date" type="date" value={date} max={dateInputValue()} onChange={(event) => { setDate(event.target.value); setError(null) }} required />
            <Select label="Category" value={formCategory} onChange={(event) => { setFormCategory(event.target.value as ExpenseCategory); setError(null) }}>
              {categories.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
            </Select>
            <Input label="Description" placeholder="e.g. Carry bags and trays" value={description} onChange={(event) => { setDescription(event.target.value); setError(null) }} className="sm:col-span-2" required />
            <Input label="Amount (₹)" type="number" min="1" step="1" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(null) }} required />
          </div>
          {error ? <Notice tone="warning" title="Could not save expense">{error}</Notice> : null}
        </form>
      </Modal>
    </div>
  )
}
