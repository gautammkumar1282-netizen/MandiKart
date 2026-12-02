/**
 * Integer-paise money helpers.
 *
 * Product prices are stored as numeric(10,2) and quantities as numeric(10,3).
 * The browser only needs money for display and cart estimates; the database is
 * authoritative. To avoid floating-point drift in the final totals, every
 * monetary calculation is done in integer paise (and integer milli-units for
 * quantity) before being formatted.
 */

const PAISE_PER_RUPEE = 100
const QUANTITY_SCALE = 1000

/** Converts a rupee value from the database into integer paise. */
export function toPaise(value: number | string): number {
  const text = String(value).trim()
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) return Math.round(Number(value) * PAISE_PER_RUPEE)

  const sign = match[1] === '-' ? -1 : 1
  const whole = Number(match[2])
  const fraction = (match[3] ?? '').padEnd(3, '0').slice(0, 3)
  const milli = whole * QUANTITY_SCALE + Number(fraction)
  return sign * Math.round(milli / (QUANTITY_SCALE / PAISE_PER_RUPEE))
}

/** Converts integer paise back into a rupee number for formatting. */
export function fromPaise(paise: number): number {
  return paise / PAISE_PER_RUPEE
}

/** Converts a quantity such as 0.25 kg into integer milli-units. */
export function toQuantityMilli(quantity: number | string): number {
  const text = String(quantity).trim()
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) return Math.round(Number(quantity) * QUANTITY_SCALE)

  const sign = match[1] === '-' ? -1 : 1
  const whole = Number(match[2])
  const fraction = (match[3] ?? '').padEnd(3, '0').slice(0, 3)
  return sign * (whole * QUANTITY_SCALE + Number(fraction))
}

export function fromQuantityMilli(milli: number): number {
  return milli / QUANTITY_SCALE
}

/**
 * Rounds `unitPrice × quantity` to paise using integer arithmetic.
 * ₹40/kg × 0.5 kg = 4000 paise × 500 milli / 1000 = 2000 paise = ₹20.
 */
export function lineTotalPaise(unitPrice: number | string, quantity: number | string): number {
  const pricePaise = BigInt(toPaise(unitPrice))
  const quantityMilli = BigInt(toQuantityMilli(quantity))
  const product = pricePaise * quantityMilli
  // Add half a paisa before truncating to round half up.
  return Number((product + BigInt(QUANTITY_SCALE / 2)) / BigInt(QUANTITY_SCALE))
}

export function sumPaise(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0)
}

export function lineTotalRupees(unitPrice: number | string, quantity: number | string): number {
  return fromPaise(lineTotalPaise(unitPrice, quantity))
}
