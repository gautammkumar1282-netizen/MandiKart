import { describe, expect, it } from 'vitest'
import { isRiderLoginEmail, riderLoginEmail } from './riderAuth'

describe('rider login address', () => {
  it('derives a stable private address from the mobile number', () => {
    expect(riderLoginEmail('9000000002')).toBe('9000000002@rider.mandikart.app')
    expect(riderLoginEmail('90000 00002')).toBe('9000000002@rider.mandikart.app')
    expect(riderLoginEmail('+91 9000000002')).toBe('919000000002@rider.mandikart.app')
  })

  it('recognises rider addresses only', () => {
    expect(isRiderLoginEmail('9000000002@rider.mandikart.app')).toBe(true)
    expect(isRiderLoginEmail('9000000002@RIDER.MANDIKART.APP')).toBe(true)
    expect(isRiderLoginEmail('asha@demo.sabzi.test')).toBe(false)
    expect(isRiderLoginEmail(null)).toBe(false)
  })
})
