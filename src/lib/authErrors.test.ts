import { describe, expect, it } from 'vitest'
import {
  DUPLICATE_EMAIL_MESSAGE,
  DUPLICATE_PHONE_MESSAGE,
  friendlySignupError,
  isDuplicateAccountMessage,
} from './authErrors'

describe('friendly signup errors', () => {
  it('explains that an existing email cannot sign up again', () => {
    expect(
      friendlySignupError(new Error('User already registered')),
    ).toBe(DUPLICATE_EMAIL_MESSAGE)
    expect(
      friendlySignupError(new Error('A user with this email address has already been registered')),
    ).toBe(DUPLICATE_EMAIL_MESSAGE)
  })

  it('explains that an existing mobile number cannot sign up again', () => {
    expect(
      friendlySignupError(new Error('Database error saving new user')),
    ).toBe(DUPLICATE_PHONE_MESSAGE)
    expect(
      friendlySignupError(
        new Error(
          'duplicate key value violates unique constraint "profiles_phone_key"',
        ),
      ),
    ).toBe(DUPLICATE_PHONE_MESSAGE)
  })

  it('passes through unexpected errors unchanged', () => {
    expect(friendlySignupError(new Error('Network request failed'))).toBe(
      'Network request failed',
    )
    expect(friendlySignupError('Rate limit exceeded')).toBe('Rate limit exceeded')
    expect(friendlySignupError(null)).toBe('Could not create the account.')
  })

  it('recognises only duplicate-account messages as actionable', () => {
    expect(isDuplicateAccountMessage(DUPLICATE_EMAIL_MESSAGE)).toBe(true)
    expect(isDuplicateAccountMessage(DUPLICATE_PHONE_MESSAGE)).toBe(true)
    expect(isDuplicateAccountMessage('Network request failed')).toBe(false)
  })
})
