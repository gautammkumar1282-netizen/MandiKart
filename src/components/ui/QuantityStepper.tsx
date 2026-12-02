import { Minus, Plus } from 'lucide-react'
import { cn, formatQuantity } from '../../lib/utils'

export function QuantityStepper({
  value,
  step,
  unitLabel,
  onChange,
  min = 0,
  max,
  size = 'md',
  disabled,
  disabledReason,
}: {
  value: number
  step: number
  unitLabel: string
  onChange: (value: number) => void
  min?: number
  max: number
  size?: 'sm' | 'md'
  disabled?: boolean
  disabledReason?: string
}) {
  const decrement = () => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000))
  const increment = () =>
    onChange(Math.min(max, Math.round((value + step) * 1000) / 1000))
  const atMax = value >= max

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-xl border border-brand-200 bg-white',
        disabled && 'opacity-60',
        size === 'sm' ? 'h-8' : 'h-10',
      )}
      title={disabled ? disabledReason : undefined}
    >
      <button
        type="button"
        className={cn(
          'flex h-full items-center justify-center text-brand-800 disabled:cursor-not-allowed disabled:text-muted',
          size === 'sm' ? 'w-8' : 'w-10',
        )}
        onClick={decrement}
        disabled={disabled || value <= min}
        aria-label={`Decrease quantity of ${unitLabel}`}
      >
        <Minus className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
      <span
        className={cn(
          'num min-w-12 border-x border-brand-100 px-2 text-center font-semibold text-ink',
          size === 'sm' ? 'text-[11px]' : 'text-xs',
        )}
      >
        {formatQuantity(value, unitLabel)}
      </span>
      <button
        type="button"
        className={cn(
          'flex h-full items-center justify-center text-brand-800 disabled:cursor-not-allowed disabled:text-muted',
          size === 'sm' ? 'w-8' : 'w-10',
        )}
        onClick={increment}
        disabled={disabled || atMax}
        aria-label={`Increase quantity of ${unitLabel}`}
      >
        <Plus className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
    </div>
  )
}
