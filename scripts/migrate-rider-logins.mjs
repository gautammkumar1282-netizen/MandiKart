/**
 * Move existing rider accounts onto the private mobile-based login address.
 *
 * Riders sign in with their mobile number and the password the owner assigned.
 * Supabase still authenticates them with email + password internally, using a
 * deterministic address that is never shown in the app:
 *
 *   9000000002  ->  9000000002@rider.mandikart.app
 *
 * Passwords are left untouched. Run with:
 *   node --env-file=.env.seed scripts/migrate-rider-logins.mjs
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in .env.seed.')
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
const domain = 'rider.mandikart.app'

const { data: profiles, error } = await admin
  .from('profiles')
  .select('id,full_name,phone,email,is_active')
  .eq('role', 'delivery')
if (error) throw error

for (const profile of profiles ?? []) {
  if (!profile.phone || !/^[6-9][0-9]{9}$/.test(profile.phone)) {
    console.log(`skip ${profile.full_name}: invalid mobile ${profile.phone ?? '(missing)'}`)
    continue
  }
  const email = `${profile.phone}@${domain}`
  if (profile.email === email) {
    console.log(`ok   ${profile.full_name}: ${email}`)
    continue
  }
  const { error: authError } = await admin.auth.admin.updateUserById(profile.id, {
    email,
    email_confirm: true,
  })
  if (authError) {
    console.log(`fail ${profile.full_name}: ${authError.message}`)
    continue
  }
  const { error: profileError } = await admin
    .from('profiles')
    .update({ email })
    .eq('id', profile.id)
  if (profileError) {
    console.log(`fail ${profile.full_name} profile: ${profileError.message}`)
    continue
  }
  console.log(`done ${profile.full_name}: ${email}`)
}
