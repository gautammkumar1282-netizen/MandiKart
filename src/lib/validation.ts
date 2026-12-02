import type { AddressInput } from '../types'

export type FieldErrors = Record<string, string>

export function isValidPhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone.replace(/\s/g, ''))
}

export function isValidPincode(pincode: string): boolean {
  return /^\d{6}$/.test(pincode)
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validateAddress(address: AddressInput): FieldErrors {
  const errors: FieldErrors = {}
  if (!address.label.trim()) errors.label = 'Give this address a short label.'
  if (!address.contactName.trim()) errors.contactName = 'Enter the recipient name.'
  if (!isValidPhone(address.phone)) errors.phone = 'Enter a valid 10-digit mobile number.'
  if (!address.line1.trim()) errors.line1 = 'Enter the house or building details.'
  if (!address.city.trim()) errors.city = 'Enter the city.'
  if (!isValidPincode(address.pincode)) errors.pincode = 'Enter a valid 6-digit pincode.'
  return errors
}

export function validateProductForm(input: {
  name: string
  hindiName: string
  categoryId: string
  price: string
  stockQty: string
  unitLabel: string
  step: string
  minOrderQty: string
  unit: 'kg' | 'piece' | 'bunch' | 'pack'
  description: string
}): FieldErrors {
  const errors: FieldErrors = {}
  if (!input.name.trim()) errors.name = 'English name is required.'
  if (!input.hindiName.trim()) errors.hindiName = 'Hindi name is required.'
  if (!input.categoryId) errors.categoryId = 'Choose a category.'
  if (!input.unitLabel.trim()) errors.unitLabel = 'Enter a unit, for example kg or piece.'
  if (!input.price || Number(input.price) <= 0) errors.price = 'Enter a price greater than zero.'
  if (input.stockQty === '' || Number.isNaN(Number(input.stockQty)) || Number(input.stockQty) < 0) {
    errors.stockQty = 'Stock must be zero or more.'
  }
  if (!input.description.trim()) errors.description = 'Add a short description.'

  const step = Number(input.step)
  const minOrderQty = Number(input.minOrderQty)
  if (!input.step || !Number.isFinite(step) || step <= 0) {
    errors.step = 'Pack step must be greater than zero.'
  } else if (input.unit !== 'kg' && step !== Math.trunc(step)) {
    errors.step = 'Count-based products need a whole-number step.'
  }
  if (!input.minOrderQty || !Number.isFinite(minOrderQty) || minOrderQty <= 0) {
    errors.minOrderQty = 'Minimum order quantity must be greater than zero.'
  } else if (input.unit !== 'kg' && minOrderQty !== Math.trunc(minOrderQty)) {
    errors.minOrderQty = 'Use a whole number for count-based products.'
  } else if (step > 0 && minOrderQty < step) {
    errors.minOrderQty = 'Minimum cannot be smaller than the pack step.'
  }
  return errors
}

export function validatePassword(password: string): string | undefined {
  if (password.length < 6) return 'Use at least 6 characters.'
  return undefined
}

export function validateCustomerForm(input: {
  name: string
  phone: string
  email?: string
}): FieldErrors {
  const errors: FieldErrors = {}
  if (input.name.trim().length < 2) errors.name = 'Enter your full name.'
  if (!isValidPhone(input.phone)) errors.phone = 'Enter a valid 10-digit mobile number.'
  if (input.email && !isValidEmail(input.email)) errors.email = 'Enter a valid email address.'
  return errors
}
