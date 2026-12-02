import { useEffect, useRef } from 'react'
import { Check, Clock, XCircle } from 'lucide-react'
import { formatDateTime } from '../../lib/utils'
import { ORDER_STATUS_LABELS } from '../../lib/business'
import type { OrderTimelineEntry, OrderStatus } from '../../types'

const flow: OrderStatus[] = [
  'placed',
  'confirmed',
  'packed',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
]

export function OrderTimeline({ timeline }: { timeline: OrderTimelineEntry[] }) {
  const cancelled = timeline.some((entry) => entry.status === 'cancelled')
  const reached = new Set(timeline.map((entry) => entry.status))
  const latest = timeline[timeline.length - 1]
  const currentIndex = latest ? flow.indexOf(latest.status) : -1

  // Narrow screens cannot show all seven steps at once, so keep the step the
  // order is actually on in view instead of leaving it scrolled off-screen.
  const scrollerRef = useRef<HTMLDivElement>(null)
  const currentStepRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    const step = currentStepRef.current
    if (!scroller || !step) return
    const scrollerRect = scroller.getBoundingClientRect()
    const stepRect = step.getBoundingClientRect()
    const delta =
      stepRect.left + stepRect.width / 2 - (scrollerRect.left + scrollerRect.width / 2)
    scroller.scrollLeft = Math.max(0, scroller.scrollLeft + delta)
  }, [latest?.status])

  if (cancelled) {
    return (
      <ol className="space-y-0">
        {timeline.map((entry, index) => {
          const isLast = index === timeline.length - 1
          return (
            <li key={`${entry.status}-${entry.at}`} className="relative flex gap-3 pb-5 last:pb-0">
              {!isLast ? <span className="absolute left-[11px] top-6 h-full w-px bg-line" /> : null}
              <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-tomato">
                <XCircle className="h-4 w-4" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-semibold text-ink">{ORDER_STATUS_LABELS[entry.status]}</p>
                <p className="mt-0.5 text-xs text-muted">{entry.note}</p>
                <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted/80">
                  {formatDateTime(entry.at)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <div className="min-w-0">
      {currentIndex >= 0 ? (
        <p className="mb-2 text-[11px] font-semibold text-muted sm:hidden" aria-live="polite">
          Step {currentIndex + 1} of {flow.length} ·{' '}
          <span className="text-brand-800">{ORDER_STATUS_LABELS[flow[currentIndex]]}</span>
        </p>
      ) : null}
      <div ref={scrollerRef} className="no-scrollbar mb-6 min-w-0 overflow-x-auto pb-1">
        <div className="flex min-w-[34rem] items-start gap-0">
          {flow.map((status, index) => {
          const done = reached.has(status)
          const current = latest?.status === status
          return (
            <div key={status} className="flex min-w-0 flex-1 items-start">
              <div
                ref={current ? currentStepRef : undefined}
                className="flex min-w-16 flex-1 flex-col items-center gap-1.5 text-center"
              >
                <span
                  aria-current={current ? 'step' : undefined}
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ${
                    current
                      ? 'bg-brand-700 text-white ring-4 ring-brand-100'
                      : done
                        ? 'bg-brand-100 text-brand-800'
                        : 'bg-cream text-muted'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <span
                  className={`max-w-16 text-[9px] font-semibold leading-tight ${
                    done ? 'text-ink' : 'text-muted'
                  }`}
                >
                  {ORDER_STATUS_LABELS[status]}
                </span>
              </div>
              {index < flow.length - 1 ? (
                <span
                  className={`mt-3.5 h-0.5 w-full min-w-2 ${done ? 'bg-brand-300' : 'bg-line'}`}
                />
              ) : null}
            </div>
            )
          })}
        </div>
      </div>

      <ol className="space-y-0">
        {[...timeline].reverse().map((entry, index) => {
          const isLast = index === timeline.length - 1
          return (
            <li key={`${entry.status}-${entry.at}`} className="relative flex gap-3 pb-5 last:pb-0">
              {!isLast ? <span className="absolute left-[11px] top-6 h-full w-px bg-line" /> : null}
              <span className="relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Clock className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{ORDER_STATUS_LABELS[entry.status]}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{entry.note}</p>
                <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted/80">
                  {formatDateTime(entry.at)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
