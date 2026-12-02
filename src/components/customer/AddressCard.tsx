import type { ReactNode } from 'react'
import { MapPin, Phone } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { Address } from '../../types'
import { Badge } from '../ui/Badge'

export function AddressCard({
  address,
  selected,
  onSelect,
  actions,
  className,
}: {
  address: Address
  selected?: boolean
  onSelect?: () => void
  actions?: ReactNode
  className?: string
}) {
  const body = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-ink">{address.label}</span>
        {address.isDefault ? <Badge tone="green">Default</Badge> : null}
        {address.id.startsWith('addr_') ? null : <Badge tone="slate">Saved</Badge>}
      </div>
      <p className="mt-1.5 text-sm font-medium text-ink">{address.contactName}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">
        {address.line1}
        {address.line2 ? `, ${address.line2}` : ''}
        {address.landmark ? `, ${address.landmark}` : ''}
      </p>
      <p className="text-xs leading-relaxed text-muted">
        {address.city} — {address.pincode}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <Phone className="h-3.5 w-3.5" />
        {address.phone}
      </p>
    </>
  )

  return (
    <div
      className={cn(
        'rounded-2xl border bg-white p-4',
        selected ? 'border-brand-500 ring-2 ring-brand-500/10' : 'border-line',
        className,
      )}
    >
      {onSelect ? (
        <button type="button" onClick={onSelect} className="flex w-full gap-3 text-left">
          <span
            className={cn(
              'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
              selected ? 'border-brand-600' : 'border-line',
            )}
            aria-hidden="true"
          >
            {selected ? <span className="h-2 w-2 rounded-full bg-brand-600" /> : null}
          </span>
          <span className="min-w-0">
            <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
              <MapPin className="h-3 w-3" />
              Delivery address
            </span>
            {body}
          </span>
        </button>
      ) : (
        body
      )}
      {actions ? <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">{actions}</div> : null}
    </div>
  )
}
