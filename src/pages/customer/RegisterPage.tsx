import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, KeyRound, Mail, MailCheck, Phone, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Input, Checkbox } from '../../components/ui/Input'
import {
  isValidEmail,
  isValidPhone,
  validateCustomerForm,
  validatePassword,
} from '../../lib/validation'
import { normalizePhone } from '../../lib/utils'
import { isDuplicateAccountMessage } from '../../lib/authErrors'

export function RegisterPage() {
  usePageTitle('Create a customer account')
  const { session, registerCustomer } = useAuth()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectParam = searchParams.get('redirect')
  const redirect = redirectParam?.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : '/account'

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [accountExists, setAccountExists] = useState(false)

  useEffect(() => {
    if (session?.role === 'customer') navigate(redirect, { replace: true })
  }, [session, navigate, redirect])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const formErrors = validateCustomerForm({ name, phone, email })
    const passwordError = validatePassword(password)
    if (passwordError) formErrors.password = passwordError
    if (password !== confirmPassword) formErrors.confirmPassword = 'The passwords do not match.'
    if (!email.trim()) formErrors.email = 'Enter your email address.'
    else if (!isValidEmail(email)) formErrors.email = 'Enter a valid email address.'
    if (!isValidPhone(phone)) formErrors.phone = 'Enter a valid 10-digit mobile number.'
    setErrors(formErrors)
    if (Object.keys(formErrors).length) return

    setSubmitting(true)
    try {
      const created = await registerCustomer({ name, phone: normalizePhone(phone), email, password })
      if (!created) {
        setPendingEmail(email.trim().toLowerCase())
        return
      }
      toast.success('Account created. Welcome to MandiKart.')
      navigate(redirect, { replace: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not create the account.'
      setErrors({ form: message })
      setAccountExists(isDuplicateAccountMessage(message))
    } finally {
      setSubmitting(false)
    }
  }

  if (session && session.role !== 'customer') {
    return (
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">Switch accounts first</h1>
        <p className="mt-2 text-sm text-muted">
          You are signed in as {session.name} ({session.role}). Sign out before creating a customer account.
        </p>
        <Link to="/login" className="mt-5 inline-block"><Button>Go to customer sign in</Button></Link>
      </div>
    )
  }

  if (pendingEmail) {
    return (
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Almost there</p>
        </div>
        <span className="mt-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <MailCheck className="h-6 w-6" />
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">Check your email.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Your account is created. Open the confirmation link sent to{' '}
          <span className="font-semibold text-ink">{pendingEmail}</span>, then sign in.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          No email yet? Check spam, or ask the store owner to confirm your account manually.
        </p>
        <Link to="/login" className="mt-5 inline-block">
          <Button>Go to sign in <ArrowRight className="h-4 w-4" /></Button>
        </Link>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">New customer</p>
      </div>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Create your account.</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        One account for checkout, saved addresses and order history.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <Input
          label="Full name"
          autoComplete="name"
          placeholder="Your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          leading={<UserRound className="h-4 w-4" />}
          required
        />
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
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
          leading={<Mail className="h-4 w-4" />}
          required
        />
        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="At least 6 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          leading={<KeyRound className="h-4 w-4" />}
          required
        />
        <Input
          label="Confirm password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Enter the password again"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={errors.confirmPassword}
          required
        />
        <Checkbox
          label="Show passwords"
          checked={showPassword}
          onChange={(event) => setShowPassword(event.target.checked)}
          className="text-xs"
        />
        {errors.form ? (
          <div className="rounded-xl border border-tomato/20 bg-tomato/5 p-3" role="alert">
            <p className="text-xs font-semibold text-tomato">{errors.form}</p>
            {accountExists ? (
              <Link
                to={`/login${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}
                className="mt-1 inline-block text-xs font-bold text-brand-700 hover:underline"
              >
                Sign in to your account
              </Link>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Create account <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link
          to={`/login${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}
          className="font-bold text-brand-700 hover:underline"
        >
          Sign in
        </Link>
      </p>
      <p className="mt-4 text-center text-[10px] leading-relaxed text-muted">
        Your details are kept private. Use a unique password you do not use elsewhere.
      </p>
    </div>
  )
}
