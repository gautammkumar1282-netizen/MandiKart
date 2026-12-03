import { Badge } from './Badge'

/**
 * Shows whether the live connection is attached. The workspace stays usable
 * without it; the badge only tells the owner if changes arrive on their own.
 */
export function LiveBadge({ live }: { live: boolean }) {
  return (
    <Badge tone={live ? 'green' : 'slate'}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-brand-700' : 'bg-slate-400'}`}
      />
      {live ? 'Live' : 'Reconnecting'}
    </Badge>
  )
}
