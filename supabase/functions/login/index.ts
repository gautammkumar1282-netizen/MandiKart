import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const ROLES = new Set(['customer', 'delivery'])
const INVALID = 'Invalid mobile number or password.'

function normalisePhone(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits
}

// Best-effort throttle. Edge Function instances are short lived, so this only
// slows repeated guessing on the same warm instance; Supabase Auth still has
// its own rate limits behind it.
const attempts = new Map<string, number[]>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 12

function tooManyAttempts(key: string): boolean {
  const now = Date.now()
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < WINDOW_MS)
  attempts.set(key, recent)
  return recent.length >= MAX_ATTEMPTS
}

function recordAttempt(key: string) {
  const recent = attempts.get(key) ?? []
  recent.push(Date.now())
  attempts.set(key, recent)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !anonKey || !serviceKey) {
      return json({ error: 'Supabase function secrets are incomplete.' }, 500)
    }

    const body = (await req.json()) as Record<string, unknown>
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const role = typeof body.role === 'string' && ROLES.has(body.role) ? body.role : 'customer'

    if (!identifier || !password) return json({ error: 'Enter your mobile number and password.' }, 400)
    if (identifier.includes('@')) {
      return json({ error: 'Use the email sign-in for email addresses.' }, 400)
    }

    const phone = normalisePhone(identifier)
    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      return json({ error: 'Enter a valid 10-digit mobile number.' }, 400)
    }

    const throttleKey = `${role}:${phone}`
    if (tooManyAttempts(throttleKey)) {
      return json({ error: 'Too many attempts. Try again in a few minutes.' }, 429)
    }
    recordAttempt(throttleKey)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    // Older rows may still hold a country code or a leading zero, so accept the
    // three shapes the same number can take. New rows are stored as 10 digits.
    const { data: profiles, error: profileError } = await admin
      .from('profiles')
      .select('email,role,is_active')
      .in('phone', [phone, `91${phone}`, `0${phone}`])
      .eq('role', role)
      .order('created_at', { ascending: false })
      .limit(5)

    if (profileError) {
      return json({ error: 'Sign in is temporarily unavailable. Try again.' }, 500)
    }

    const candidates = (profiles ?? []).filter((profile) => profile.email && profile.is_active)
    if (!candidates.length) return json({ error: INVALID }, 400)

    // Verify the password through Supabase Auth. The resolved address never
    // leaves the server, so the login form cannot reveal account emails. Trying
    // each matching row also keeps duplicate phone entries from locking a
    // customer out of the account whose password they actually know.
    for (const profile of candidates) {
      const tokenResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: profile.email, password }),
      })

      if (!tokenResponse.ok) continue

      const session = (await tokenResponse.json()) as {
        access_token?: string
        refresh_token?: string
      }
      if (!session.access_token || !session.refresh_token) continue

      return json({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      })
    }

    return json({ error: INVALID }, 400)
  } catch {
    return json({ error: 'Sign in failed. Try again.' }, 400)
  }
})
