import { useMemo, useState, type FormEvent } from 'react'
import {
  Bike,
  CalendarDays,
  CheckCircle2,
  Pencil,
  Phone,
  Plus,
  Search,
  UserRound,
  Users,
} from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { StatCard } from '../../components/ui/StatCard'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Checkbox, Input, Select } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { PAY_MODEL_INFO, calculateEmployeeEarnings } from '../../lib/business'
import { dateInputValue, formatCurrency, formatDate, normalizePhone, pluralize } from '../../lib/utils'
import type { DeliveryEmployee, EmployeeInput, PayModel } from '../../types'

interface EmployeeForm {
  name: string
  phone: string
  email: string
  vehicle: string
  password: string
  payModel: PayModel
  payRate: string
  isActive: boolean
  isOnDuty: boolean
}

function emptyForm(): EmployeeForm {
  return {
    name: '',
    phone: '',
    email: '',
    vehicle: '',
    password: '',
    payModel: 'per_delivery',
    payRate: '60',
    isActive: true,
    isOnDuty: false,
  }
}

export function AdminEmployeesPage() {
  usePageTitle('Delivery employees')
  const { employees, orders, saveEmployee, toggleEmployeeDuty } = useData()
  const { toast } = useFeedback()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<DeliveryEmployee | null>(null)
  const [form, setForm] = useState<EmployeeForm>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const monthStart = new Date()
  monthStart.setDate(1)
  const monthFrom = dateInputValue(monthStart)
  const monthTo = dateInputValue()
  const activeCount = employees.filter((employee) => employee.isActive).length
  const onDutyCount = employees.filter((employee) => employee.isActive && employee.isOnDuty).length

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return employees.filter((employee) => {
      if (filter === 'active' && !employee.isActive) return false
      if (filter === 'inactive' && employee.isActive) return false
      if (needle && !employee.name.toLowerCase().includes(needle) && !employee.phone.includes(needle) && !employee.vehicle.toLowerCase().includes(needle)) {
        return false
      }
      return true
    })
  }, [employees, query, filter])

  function openNew() {
    setEditing(null)
    setForm(emptyForm())
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(employee: DeliveryEmployee) {
    setEditing(employee)
    setForm({
      name: employee.name,
      phone: employee.phone,
      email: employee.email,
      vehicle: employee.vehicle,
      password: '',
      payModel: employee.payModel,
      payRate: String(employee.payRate),
      isActive: employee.isActive,
      isOnDuty: employee.isOnDuty,
    })
    setFormError(null)
    setModalOpen(true)
  }

  function update<K extends keyof EmployeeForm>(key: K, value: EmployeeForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setFormError(null)
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!form.name.trim()) {
      setFormError('Enter the employee name.')
      return
    }
    if (normalizePhone(form.phone).length !== 10) {
      setFormError('Enter a valid 10-digit mobile number.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('Enter a valid email address for the rider login.')
      return
    }
    if (!form.vehicle.trim()) {
      setFormError('Add the rider vehicle details.')
      return
    }
    if (!editing && form.password.length < 6) {
      setFormError('Set a password of at least 6 characters for the new rider.')
      return
    }
    if (editing && form.password && form.password.length < 6) {
      setFormError('A new password must be at least 6 characters.')
      return
    }
    const input: EmployeeInput = {
      name: form.name.trim(),
      phone: normalizePhone(form.phone),
      email: form.email.trim().toLowerCase(),
      vehicle: form.vehicle.trim(),
      isActive: form.isActive,
      isOnDuty: form.isActive && form.isOnDuty,
      payModel: form.payModel,
      payRate: Number(form.payRate),
      password: form.password || undefined,
    }
    setSaving(true)
    try {
      await saveEmployee(input, editing?.id)
      toast.success(editing ? 'Delivery employee updated.' : 'Delivery employee added.')
      setModalOpen(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The employee could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDuty(employee: DeliveryEmployee) {
    try {
      await toggleEmployeeDuty(employee.id)
      toast.success(employee.isOnDuty ? `${employee.name} is now off duty.` : `${employee.name} is now on duty.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Duty status could not be updated.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Team"
        title="Delivery employees"
        description="Manage rider accounts, duty status and pay models. Riders sign in with their own email and password."
        actions={<Button onClick={openNew}><Plus className="h-4 w-4" /> Add rider</Button>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Active employees" value={activeCount} hint={`${employees.length} total accounts`} icon={<Users className="h-4 w-4" />} />
        <StatCard label="On duty now" value={onDutyCount} hint="Available for new assignments" icon={<CheckCircle2 className="h-4 w-4" />} tone={onDutyCount ? 'green' : 'amber'} />
        <StatCard label="Active jobs" value={orders.filter((order) => order.assignedTo && ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status)).length} hint="With riders at the moment" icon={<Bike className="h-4 w-4" />} tone="blue" />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, phone or vehicle" label="Search employees" className="flex-1" />
          <div className="flex gap-1 rounded-xl bg-cream p-1">
            {([
              ['all', 'All'],
              ['active', 'Active'],
              ['inactive', 'Inactive'],
            ] as Array<['all' | 'active' | 'inactive', string]>).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${filter === value ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length ? (
          <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((employee) => {
              const activeJobs = orders.filter((order) => order.assignedTo === employee.id && ['assigned', 'picked_up', 'out_for_delivery'].includes(order.status))
              const earnings = calculateEmployeeEarnings(employee, orders, monthFrom, monthTo)
              const monogram = employee.name.split(' ').map((part) => part[0]).slice(0, 2).join('')
              return (
                <div key={employee.id} className={`rounded-2xl border p-4 ${employee.isActive ? 'border-line bg-white' : 'border-dashed border-line bg-cream/40 opacity-80'}`}>
                  <div className="flex items-start gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${employee.isOnDuty ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500'}`}>
                      {monogram}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-ink">{employee.name}</p>
                        {!employee.isActive ? <Badge tone="slate">Inactive</Badge> : <Badge tone={employee.isOnDuty ? 'green' : 'amber'}>{employee.isOnDuty ? 'On duty' : 'Off duty'}</Badge>}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                        <Bike className="h-3 w-3" /> {employee.vehicle}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(employee)} aria-label={`Edit ${employee.name}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="mt-3 space-y-1.5 text-[10px] text-muted">
                    <a href={`tel:${employee.phone}`} className="flex items-center gap-1.5 font-semibold text-ink hover:text-brand-700">
                      <Phone className="h-3 w-3" /> {employee.phone}
                    </a>
                    <p className="flex items-center gap-1.5"><CalendarDays className="h-3 w-3" /> Joined {formatDate(employee.joinedAt)}</p>
                  </div>

                  <div className="mt-3 rounded-xl bg-cream/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{PAY_MODEL_INFO[employee.payModel].label}</p>
                        <p className="num mt-0.5 text-sm font-extrabold text-ink">
                          {formatCurrency(earnings.amount)}
                          <span className="ml-1 text-[9px] font-medium text-muted">
                            {employee.payModel === 'commission' ? `${employee.payRate}%` : employee.payModel === 'fixed_salary' ? '/ month' : `/ ${formatCurrency(employee.payRate)} per delivery`}
                          </span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-bold uppercase tracking-wide text-muted">This month</p>
                        <p className="mt-0.5 text-[10px] text-ink">{pluralize(earnings.deliveredCount, 'delivery', 'deliveries')}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      variant={employee.isOnDuty ? 'secondary' : 'soft'}
                      className="flex-1"
                      disabled={!employee.isActive}
                      onClick={() => handleDuty(employee)}
                    >
                      {employee.isOnDuty ? 'Set off duty' : 'Set on duty'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openEdit(employee)}>Edit</Button>
                  </div>
                  <p className="mt-2 text-[9px] text-muted">
                    {activeJobs.length ? `${pluralize(activeJobs.length, 'active job')} in progress` : 'No active jobs'}
                  </p>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No employees match"
              description="Try another name or filter."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setFilter('all') }}>Clear filters</Button>}
            />
          </div>
        )}
        <div className="border-t border-line px-4 py-2.5 text-[10px] text-muted">
          Rider logins are managed in Supabase Auth. Changing a password does not affect existing orders.
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add delivery employee'}
        description={editing ? 'Update the rider record. Leave the password blank to keep the existing login.' : 'Create a rider account for the delivery workspace.'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="employee-form" loading={saving}>{editing ? 'Save changes' : 'Add employee'}</Button>
          </div>
        }
      >
        <form id="employee-form" onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Full name" value={form.name} onChange={(event) => update('name', event.target.value)} leading={<UserRound className="h-4 w-4" />} required />
            <Input label="Mobile number" type="tel" inputMode="numeric" value={form.phone} onChange={(event) => update('phone', normalizePhone(event.target.value))} leading={<Phone className="h-4 w-4" />} required />
            <Input label="Login email" type="email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} className="sm:col-span-2" required />
            <Input label="Vehicle" placeholder="Bike / scooter and number" value={form.vehicle} onChange={(event) => update('vehicle', event.target.value)} leading={<Bike className="h-4 w-4" />} className="sm:col-span-2" required />
            <Input
              label={editing ? 'New password (optional)' : 'Login password'}
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              hint={editing ? 'Leave blank to keep the current password.' : 'At least 6 characters.'}
              required={!editing}
            />
            <Select label="Pay model" value={form.payModel} onChange={(event) => update('payModel', event.target.value as PayModel)}>
              {(Object.keys(PAY_MODEL_INFO) as PayModel[]).map((model) => (
                <option key={model} value={model}>{PAY_MODEL_INFO[model].label}</option>
              ))}
            </Select>
            <Input
              label={form.payModel === 'commission' ? 'Commission rate (%)' : form.payModel === 'fixed_salary' ? 'Monthly salary (₹)' : 'Rate per delivery (₹)'}
              type="number"
              min="0"
              step={form.payModel === 'commission' ? '0.5' : '1'}
              value={form.payRate}
              onChange={(event) => update('payRate', event.target.value)}
              required
            />
            <div className="space-y-2 rounded-xl bg-cream/60 p-3">
              <Checkbox label="Active account" description="Inactive riders cannot sign in." checked={form.isActive} onChange={(event) => update('isActive', event.target.checked)} />
              <Checkbox
                label="On duty"
                description="Only on-duty riders can be assigned."
                checked={form.isOnDuty && form.isActive}
                disabled={!form.isActive}
                onChange={(event) => update('isOnDuty', event.target.checked)}
              />
            </div>
          </div>
          <p className="rounded-lg bg-cream p-3 text-[10px] leading-relaxed text-muted">
            {PAY_MODEL_INFO[form.payModel].description}
          </p>
          {formError ? <Notice tone="warning" title="Could not save employee">{formError}</Notice> : null}
        </form>
      </Modal>
    </div>
  )
}
