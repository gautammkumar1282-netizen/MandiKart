import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ScreenLoading } from '../components/ui'
import {
  errorMessage,
  functionErrorMessage,
  getSupabase,
  isSupabaseConfigured,
} from '../lib/supabase'
import { platform } from '../lib/platform'
import {
  DUPLICATE_EMAIL_MESSAGE,
  friendlySignupError,
} from '../lib/authErrors'
import { readStorage, removeStorage, writeStorage } from '../lib/storage'
import * as repo from '../services/supabaseRepository'
import { riderLoginEmail } from '../lib/riderAuth'
import type { AuthSession, UserRole } from '../types'

interface LoginInput {
  role: UserRole
  /**
   * Customer/admin sign-in address. Customers may enter an email or a mobile
   * number here; a number is resolved to its account on the server.
   */
  email?: string
  /** Rider mobile number. Resolved to the private rider login address. */
  phone?: string
  password: string
}

interface RegistrationInput {
  name: string
  phone: string
  email: string
  password: string
}

interface AuthContextValue {
  session: AuthSession | null
  isAuthenticated: boolean
  login: (input: LoginInput) => Promise<AuthSession>
  registerCustomer: (input: RegistrationInput) => Promise<AuthSession | null>
  logout: () => Promise<void>
  updateProfile: (input: { name: string; email?: string }) => Promise<void>
}

interface ProfileRow {
  id: string
  role: UserRole
  full_name: string
  phone: string | null
  email: string | null
  is_active: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function loadProfile(supabase: SupabaseClient, userId: string): Promise<ProfileRow> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,role,full_name,phone,email,is_active')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new Error(`Your profile could not be loaded: ${error.message}`)
  if (!data) {
    throw new Error(
      'Your profile was not created. Apply the auth.users profile trigger migration before signing in.',
    )
  }
  return data as ProfileRow
}

function sessionFromProfile(profile: ProfileRow): AuthSession {
  return {
    userId: profile.id,
    role: profile.role,
    name: profile.full_name,
    phone: profile.phone ?? '',
    email: profile.email ?? undefined,
  }
}

// Supabase already persists the auth tokens. This mirrors the resolved profile
// as well, so a slow or offline profile request does not throw the user back to
// the sign-in screen on every visit.
const PROFILE_CACHE_KEY = `sabzi.auth-profile.${platform}.v1`
const PROFILE_CACHE_MS = 90 * 24 * 60 * 60 * 1000

interface CachedProfile {
  session: AuthSession | null
  savedAt: number
}

function cacheSession(next: AuthSession | null): void {
  if (!next) {
    removeStorage(PROFILE_CACHE_KEY)
    return
  }
  writeStorage<CachedProfile>(PROFILE_CACHE_KEY, { session: next, savedAt: Date.now() })
}

function readCachedSession(): AuthSession | null {
  const cached = readStorage<CachedProfile>(PROFILE_CACHE_KEY, { session: null, savedAt: 0 })
  if (!cached.session || !cached.savedAt) return null
  if (Date.now() - cached.savedAt > PROFILE_CACHE_MS) return null
  return cached.session
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(() => isSupabaseConfigured())
  const sequence = useRef(0)

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return

    let active = true
    const resolve = async (userId: string | null) => {
      const run = ++sequence.current
      if (!userId) {
        if (active && run === sequence.current) {
          cacheSession(null)
          setSession(null)
          setLoading(false)
        }
        return
      }

      try {
        const profile = await loadProfile(supabase, userId)
        if (!active || run !== sequence.current) return
        if (!profile.is_active) {
          await supabase.auth.signOut()
          cacheSession(null)
          setSession(null)
          setLoading(false)
          return
        }
        const next = sessionFromProfile(profile)
        cacheSession(next)
        setSession(next)
      } catch {
        if (!active || run !== sequence.current) return
        // A network hiccup should not sign the user out. Reuse the cached
        // profile for this account and keep the token for the next visit.
        const cached = readCachedSession()
        setSession(cached && cached.userId === userId ? cached : null)
      } finally {
        if (active && run === sequence.current) setLoading(false)
      }
    }

    void supabase.auth.getSession().then(({ data }) => {
      void resolve(data.session?.user.id ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const userId = nextSession?.user.id ?? null
      setTimeout(() => {
        void resolve(userId)
      }, 0)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const login = useCallback(
    async ({ role, email, phone, password }: LoginInput): Promise<AuthSession> => {
      const supabase = getSupabase()
      if (!supabase) throw new Error('Supabase is not configured.')
      const identifier = (phone ?? email ?? '').trim()
      if (!identifier) {
        throw new Error(
          role === 'delivery' ? 'Enter your mobile number.' : 'Enter your email or mobile number.',
        )
      }

      // Customers may sign in with an email or the mobile number saved on their
      // account. The server resolves the number so account emails stay private.
      const usePhoneLookup = role === 'customer' && !identifier.includes('@')
      if (usePhoneLookup) {
        const { data, error } = await supabase.functions.invoke('login', {
          body: { identifier, password, role },
        })
        if (error) throw new Error(await functionErrorMessage(error, 'Sign in failed.'))
        const tokens = data as { access_token?: string; refresh_token?: string }
        if (!tokens?.access_token || !tokens.refresh_token) {
          throw new Error('Sign in failed. Try again.')
        }
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        })
        if (sessionError) throw new Error(errorMessage(sessionError, 'Sign in failed.'))
      } else {
        const address = phone ? riderLoginEmail(phone) : identifier.toLowerCase()
        const { error } = await supabase.auth.signInWithPassword({
          email: address,
          password,
        })
        if (error) throw new Error(errorMessage(error, 'Sign in failed.'))
      }

      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) throw new Error('Sign in failed. Try again.')

      const profile = await loadProfile(supabase, userData.user.id)
      if (!profile.is_active) {
        await supabase.auth.signOut()
        cacheSession(null)
        throw new Error('This account is inactive. Contact the store owner.')
      }
      if (profile.role !== role) {
        await supabase.auth.signOut()
        cacheSession(null)
        throw new Error(`This account is registered as ${profile.role}, not ${role}.`)
      }
      const next = sessionFromProfile(profile)
      cacheSession(next)
      setSession(next)
      return next
    },
    [],
  )

  const registerCustomer = useCallback(
    async (input: RegistrationInput): Promise<AuthSession | null> => {
      const supabase = getSupabase()
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        options: {
          data: {
            full_name: input.name.trim(),
            phone: input.phone,
          },
        },
      })
      if (error) throw new Error(friendlySignupError(error))
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        // Supabase does not reveal an existing email directly. It returns a
        // placeholder user with no identities instead of creating a duplicate.
        throw new Error(DUPLICATE_EMAIL_MESSAGE)
      }
      if (!data.session || !data.user) {
        // The Supabase project requires email confirmation. The account exists,
        // so the page shows a "check your email" state instead of an error.
        return null
      }
      const profile = await loadProfile(supabase, data.user.id)
      if (profile.role !== 'customer') {
        await supabase.auth.signOut()
        throw new Error('Public signup can only create customer accounts.')
      }
      const next = sessionFromProfile(profile)
      cacheSession(next)
      setSession(next)
      return next
    },
    [],
  )

  const logout = useCallback(async () => {
    const supabase = getSupabase()
    if (supabase) await supabase.auth.signOut()
    cacheSession(null)
    setSession(null)
  }, [])

  const updateProfile = useCallback(
    async (input: { name: string; email?: string }) => {
      if (!session) return
      await repo.updateProfile({
        name: input.name,
        email: input.email,
        phone: session.phone,
      })
      const supabase = getSupabase()
      if (!supabase) return
      const profile = await loadProfile(supabase, session.userId)
      const next = sessionFromProfile(profile)
      cacheSession(next)
      setSession(next)
    },
    [session],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session),
      login,
      registerCustomer,
      logout,
      updateProfile,
    }),
    [session, login, registerCustomer, logout, updateProfile],
  )

  if (!isSupabaseConfigured() || !getSupabase()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-6 py-16 text-center">
        <div className="max-w-xl rounded-2xl border border-line bg-white p-6 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700">
            Backend setup required
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
            Connect this store to Supabase
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Add <span className="font-mono">VITE_SUPABASE_URL</span> and{' '}
            <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> to{' '}
            <span className="font-mono">.env</span>, then restart the dev server.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Apply the migrations and seed before signing in. See the README for the full setup.
          </p>
        </div>
      </div>
    )
  }

  if (loading) return <ScreenLoading />

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
