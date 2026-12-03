/**
 * Riders sign in with the mobile number and password assigned by the store
 * owner. Supabase's email/password provider is used internally with a stable,
 * private address derived from the mobile number, so the rider never needs an
 * email address and phone auth does not have to be enabled on the project.
 */
const RIDER_EMAIL_DOMAIN = 'rider.mandikart.app'

export function riderLoginEmail(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `${digits}@${RIDER_EMAIL_DOMAIN}`
}

export function isRiderLoginEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${RIDER_EMAIL_DOMAIN}`))
}
