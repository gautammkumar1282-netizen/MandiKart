import { cn } from '../../lib/utils'

export interface TabItem<T extends string> {
  value: T
  label: string
  count?: number
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  label = 'Filter',
}: {
  items: Array<TabItem<T>>
  value: T
  onChange: (value: T) => void
  className?: string
  label?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-cream p-1', className)}
    >
      {items.map((item) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
              active ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'num rounded-full px-1.5 py-0.5 text-[10px]',
                  active ? 'bg-brand-50 text-brand-800' : 'bg-white text-muted',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
