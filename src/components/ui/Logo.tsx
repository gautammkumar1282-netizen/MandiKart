import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn('h-9 w-9 shrink-0', className)}
      fill="none"
    >
      <rect width="64" height="64" rx="15" fill="#14713B" />
      <path
        d="M15 19h5.3l2.7 5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M23 24h25l-3.6 16.5H26.6L23 24Z" fill="#FFFFFF" />
      <path d="M35 24v-6.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M35 17.5c0-5.5 4.5-9.5 10.5-9.5 0 5.5-4.5 9.5-10.5 9.5Z" fill="#F26B21" />
      <path d="M34.3 19.3c-4.8 0-8.5-3-8.5-7.8 4.8 0 8.5 3 8.5 7.8Z" fill="#A3D65C" />
      <circle cx="28.5" cy="46" r="3.6" fill="#F26B21" />
      <circle cx="41.5" cy="46" r="3.6" fill="#F26B21" />
    </svg>
  )
}

export function Logo({
  className,
  to = '/',
  compact = false,
  onDark = false,
  subtitle = 'Roz ka fresh, ghar tak!',
  ariaLabel = 'MandiKart home',
}: {
  className?: string
  to?: string
  compact?: boolean
  onDark?: boolean
  subtitle?: string
  ariaLabel?: string
}) {
  return (
    <Link
      to={to}
      className={cn('inline-flex items-center gap-2.5 rounded-xl', className)}
      aria-label={ariaLabel}
    >
      <LogoMark />
      {!compact ? (
        <span className="leading-none">
          <span className="block text-xl font-extrabold tracking-[-0.045em]">
            <span className={onDark ? 'text-white' : 'text-brand-700'}>Mandi</span>
            <span className="text-brand-orange">Kart</span>
          </span>
          <span
            className={cn(
              'mt-1 block text-[9px] font-semibold tracking-[0.03em]',
              onDark ? 'text-white/60' : 'text-brand-700/80',
            )}
          >
            {subtitle}
          </span>
        </span>
      ) : null}
    </Link>
  )
}
