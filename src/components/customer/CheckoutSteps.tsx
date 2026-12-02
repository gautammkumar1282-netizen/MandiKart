import { Check } from 'lucide-react'
import { cn } from '../../lib/utils'

const steps = ['Address', 'Payment', 'Confirm']

export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="mb-6 flex items-center" aria-label="Checkout progress">
      {steps.map((step, index) => {
        const number = index + 1
        const done = number < current
        const active = number === current
        return (
          <li key={step} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold',
                  done
                    ? 'bg-brand-700 text-white'
                    : active
                      ? 'border-2 border-brand-700 bg-white text-brand-800'
                      : 'bg-cream text-muted',
                )}
                aria-current={active ? 'step' : undefined}
              >
                {done ? <Check className="h-3 w-3" /> : number}
              </span>
              <span className={cn('text-[11px] font-semibold', active || done ? 'text-ink' : 'text-muted')}>
                {step}
              </span>
            </div>
            {index < steps.length - 1 ? (
              <span className={cn('mx-2 h-px flex-1 sm:mx-3', done ? 'bg-brand-500' : 'bg-line')} />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
