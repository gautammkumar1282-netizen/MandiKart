import type { ReactNode } from 'react'
import { AlertTriangle, Info, ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/utils'

export function Notice({
  children,
  tone = 'info',
  title,
  className,
}: {
  children: ReactNode
  tone?: 'info' | 'warning' | 'success'
  title?: string
  className?: string
}) {
  const styles = {
    info: 'border-sky-200 bg-sky-50 text-sky-950',
    warning: 'border-amber-200 bg-amber-50 text-amber-950',
    success: 'border-brand-200 bg-brand-50 text-brand-950',
  }
  const Icon = tone === 'warning' ? AlertTriangle : tone === 'success' ? ShieldCheck : Info
  return (
    <div className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', styles[tone], className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cn(title && 'mt-0.5', 'text-[13px] opacity-90')}>{children}</div>
      </div>
    </div>
  )
}
