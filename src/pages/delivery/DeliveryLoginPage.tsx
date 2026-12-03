import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, KeyRound, Phone } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Checkbox, Input } from '../../components/ui/Input'
import { isValidPhone, validatePassword } from '../../lib/validation'
import { normalizePhone } from '../../lib/utils'

export function DeliveryLoginPage() {
  usePageTitle('Delivery sign in')
  const { session, login, logout } = useAuth()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectParam = searchParams.get('redirect')
  const redirect =
    redirectParam?.startsWith('/delivery') && !redirectParam.startsWith('//') && redirectParam !== '/delivery/login'
      ? redirectParam
      : '/delivery/orders'
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (session?.role === 'delivery') navigate(redirect, { replace: true })
  }, [session, navigate, redirect])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!isValidPhone(phone)) nextErrors.phone = 'Enter the 10-digit mobile number assigned to you.'
    const passwordError = validatePassword(password)
    if (passwordError) nextErrors.password = passwordError
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    try {
      await login({ role: 'delivery', phone: normalizePhone(phone), password })
      toast.success('Signed in to the delivery workspace.')
      navigate(redirect, { replace: true })
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : 'Sign in failed.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (session && session.role !== 'delivery') {
    return (
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Delivery access</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Another account is active.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          This browser is signed in as {session.name} ({session.role}). Sign out before using the rider
          workspace.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="danger" onClick={logout}>Sign out</Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Delivery account</p>
      </div>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Your route, clearly.</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        See assigned orders, confirm pickup, start delivery and verify handoff with the customer OTP.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <Input
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="10-digit mobile number"
          value={phone}
          onChange={(event) => setPhone(normalizePhone(event.target.value))}
          error={errors.phone}
          leading={<Phone className="h-4 w-4" />}
          required
        />
        <div>
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            leading={<KeyRound className="h-4 w-4" />}
            required
          />
          <Checkbox label="Show password" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} className="mt-2 text-xs" />
        </div>
        {errors.form ? <p className="text-xs font-semibold text-tomato" role="alert">{errors.form}</p> : null}
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Open delivery workspace <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="mt-4 text-center text-[10px] leading-relaxed text-muted">
        Use the mobile number and password assigned by the store owner. Contact the store if you
        cannot sign in.
      </p>
    </div>
  )
}
