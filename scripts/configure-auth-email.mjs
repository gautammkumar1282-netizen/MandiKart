/**
 * Brand the hosted Supabase Auth emails as MandiKart.
 *
 * Requires a Supabase personal access token with auth:read / auth:write:
 *   SUPABASE_ACCESS_TOKEN=sbp_...
 *   SUPABASE_PROJECT_REF=fbzaixjalxubgwpko   (optional; derived from SUPABASE_URL)
 *   SITE_URL=https://your-store.example      (optional; confirmation links)
 *
 * To send from your own domain, also provide custom SMTP:
 *   SMTP_HOST=smtp.your-provider.com
 *   SMTP_PORT=587
 *   SMTP_USER=...
 *   SMTP_PASS=...
 *   SMTP_ADMIN_EMAIL=hello@your-domain.com
 *
 * Run: node --env-file=.env.seed scripts/configure-auth-email.mjs
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

let token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  try {
    token = (await readFile(join(homedir(), '.supabase', 'access-token'), 'utf8')).trim()
  } catch {
    // Fall through to the message below.
  }
}
if (!token) {
  console.error(
    'Missing Supabase access token. Run `npx supabase login` or create one at https://supabase.com/dashboard/account/tokens and put it in .env.seed as SUPABASE_ACCESS_TOKEN.',
  )
  process.exit(1)
}

const projectRef =
  process.env.SUPABASE_PROJECT_REF ||
  (process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname.split('.')[0] : '')
if (!projectRef) {
  console.error('Set SUPABASE_PROJECT_REF or SUPABASE_URL.')
  process.exit(1)
}

const root = process.cwd()
const confirmation = await readFile(join(root, 'supabase/templates/confirmation.html'), 'utf8')
const recovery = await readFile(join(root, 'supabase/templates/recovery.html'), 'utf8')

const payload = {
  mailer_subjects_confirmation: 'Confirm your MandiKart account',
  mailer_subjects_recovery: 'Reset your MandiKart password',
  mailer_subjects_magic_link: 'Your MandiKart sign-in link',
  mailer_subjects_invite: 'You are invited to MandiKart',
  mailer_subjects_email_change: 'Confirm your new MandiKart email',
  mailer_templates_confirmation_content: confirmation,
  mailer_templates_recovery_content: recovery,
}

if (process.env.SITE_URL) payload.site_url = process.env.SITE_URL

const smtp = {
  smtp_host: process.env.SMTP_HOST,
  smtp_port: process.env.SMTP_PORT,
  smtp_user: process.env.SMTP_USER,
  smtp_pass: process.env.SMTP_PASS,
  smtp_admin_email: process.env.SMTP_ADMIN_EMAIL,
}
const customSmtp = Boolean(smtp.smtp_host && smtp.smtp_admin_email)
if (customSmtp) {
  // Supabase only accepts a sender name when the project sends through its own SMTP.
  payload.smtp_sender_name = 'MandiKart'
  for (const [key, value] of Object.entries(smtp)) {
    if (value) payload[key] = value
  }
}

const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/config/auth`, {
  method: 'PATCH',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payload),
})

if (!response.ok) {
  const detail = await response.text().catch(() => '')
  console.error(`Supabase rejected the auth config update (${response.status}): ${detail}`)
  process.exit(1)
}

console.log('MandiKart auth emails updated.')
console.log(`Project: ${projectRef}`)
console.log(`Custom SMTP: ${customSmtp ? 'configured (sender name: MandiKart)' : 'not configured (Supabase mailer is used)'}`)
if (!customSmtp) {
  console.log('Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_ADMIN_EMAIL to send from your own address.')
}
