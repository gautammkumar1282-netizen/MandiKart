import { errorMessage } from './supabase'

export const DUPLICATE_EMAIL_MESSAGE =
  'An account already exists with this email. Sign in instead.'

export const DUPLICATE_PHONE_MESSAGE =
  'This mobile number is already registered. Sign in or use a different number.'

export function isDuplicateAccountMessage(message: string): boolean {
  return message === DUPLICATE_EMAIL_MESSAGE || message === DUPLICATE_PHONE_MESSAGE
}

/**
 * Turns Supabase's signup failures into messages a customer can act on.
 *
 * Supabase hides an existing email behind a fake user with an empty
 * `identities` array (handled by the caller), and a duplicate mobile number
 * aborts the `handle_new_user` profile insert, which surfaces as a generic
 * "Database error saving new user" response.
 */
export function friendlySignupError(error: unknown): string {
  const message = errorMessage(error, 'Could not create the account.')
  if (/already registered|already been registered|already exists/i.test(message)) {
    return DUPLICATE_EMAIL_MESSAGE
  }
  if (
    /profiles_phone_key/i.test(message) ||
    /duplicate key value/i.test(message) ||
    /database error saving new user/i.test(message)
  ) {
    return DUPLICATE_PHONE_MESSAGE
  }
  return message
}
