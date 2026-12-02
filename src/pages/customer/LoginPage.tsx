import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, KeyRound, Mail } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useFeedback } from '../../components/ui/Feedback'
import { usePageTitle } from '../../hooks/usePageTitle'
import { Button } from '../../components/ui/Button'
import { Input, Checkbox } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { isValidEmail, validatePassword } from '../../lib/validation'

export function LoginPage() {
  usePageTitle('Customer sign in')
  const { session, login, logout } = useAuth()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectParam = searchParams.get('redirect')
  const redirect = redirectParam?.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : '/account'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (session?.role === 'customer') navigate(redirect, { replace: true })
  }, [session, navigate, redirect])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid email address.'
    const passwordError = validatePassword(password)
    if (passwordError) nextErrors.password = passwordError
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await login({ role: 'customer', email, password })
      toast.success('Signed in. Your saved addresses and orders are ready.')
      navigate(redirect, { replace: true })
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : 'Sign in failed.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (session && session.role !== 'customer') {
    return (
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">You are already signed in</h1>
        <p className="mt-2 text-sm text-muted">
          This browser session belongs to {session.name} ({session.role}). Sign out first if you want
          to use a customer account.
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
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">Customer account</p>
      </div>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Welcome back.</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Sign in to check out, track an order and keep your delivery addresses together.
      </p>

      {redirectParam ? (
        <Notice tone="info" className="mt-5">
          Sign in to continue with your checkout.
        </Notice>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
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
          <Checkbox
            label="Show password"
            checked={showPassword}
            onChange={(event) => setShowPassword(event.target.checked)}
            className="mt-2 text-xs"
          />
        </div>
        {errors.form ? <p className="text-xs font-semibold text-tomato" role="alert">{errors.form}</p> : null}
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Sign in <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        New to MandiKart?{' '}
        <Link
          to={`/register${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}
          className="font-bold text-brand-700 hover:underline"
        >
          Create an account
        </Link>
      </p>
      <p className="mt-4 text-center text-[10px] leading-relaxed text-muted">
        Authentication and account data are stored securely in Supabase.
      </p>
    </div>
  )
}
