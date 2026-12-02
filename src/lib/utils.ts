export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value)
}

export function formatQuantity(quantity: number, unitLabel: string): string {
  const label = unitLabel.trim().toLowerCase()
  const amount = formatDecimal(quantity)
  if (label === 'kg' || label === 'kilogram' || label === 'kilograms') {
    if (quantity > 0 && quantity < 1) {
      return `${Math.round(quantity * 1000)} g`
    }
    return `${amount} kg`
  }
  if (label === 'g' || label === 'gram' || label === 'grams') {
    return `${amount} g`
  }
  if (label === 'piece' || label === 'pieces') {
    return quantity === 1 ? '1 piece' : `${amount} pieces`
  }
  if (label === 'bunch' || label === 'bunches') {
    return quantity === 1 ? '1 bunch' : `${amount} bunches`
  }
  if (label === 'pack' || label === 'packs') {
    return quantity === 1 ? '1 pack' : `${amount} packs`
  }
  return `${amount} ${unitLabel}`
}

/** Drops trailing zeros so quantities read as 0.5 rather than 0.500. */
export function formatDecimal(value: number): string {
  return String(Number(roundQuantity(value)))
}

/**
 * The price suffix shown next to a rupee amount. Prices are always stored per
 * base unit (kg, piece, bunch) so 500 g of a ₹40/kg item costs ₹20.
 */
export function unitPriceLabel(unitLabel: string): string {
  const label = unitLabel.trim()
  if (!label) return '/ unit'
  return `/ ${label}`
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

export function formatShortDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(value))
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

export function formatTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

export function dateInputValue(date: Date = new Date()): string {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

/**
 * Date safe to send to Postgres `current_date` checks.
 *
 * Hosted Supabase runs in UTC while the browser may already be on the next
 * calendar day (for example after midnight in India). Using the earlier of the
 * local and UTC date avoids a "date cannot be in the future" rejection.
 */
export function serverSafeDateInputValue(date: Date = new Date()): string {
  const local = dateInputValue(date)
  const utc = date.toISOString().slice(0, 10)
  return local < utc ? local : utc
}

export function startOfDay(value: string | Date): Date {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

export function endOfDay(value: string | Date): Date {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

export function isWithinRange(value: string, from: string, to: string): boolean {
  const date = new Date(value).getTime()
  return date >= startOfDay(from).getTime() && date <= endOfDay(to).getTime()
}

export function relativeDay(value: string): string {
  const date = startOfDay(value)
  const today = startOfDay(new Date())
  const diff = Math.round((today.getTime() - date.getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff > 1 && diff < 7) return `${diff} days ago`
  return formatDate(value)
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function normalizePhone(value: string): string {
  return value.replace(/\D/g, '').slice(-10)
}

export function normalizePincode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6)
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000
}
