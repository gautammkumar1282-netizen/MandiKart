import { cn } from '../../lib/utils'
import { LogoMark } from './Logo'

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-cream', className)} aria-hidden="true" />
}

export function PageSkeleton() {
  return (
    <div className="page-container py-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32" />
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}

export function ScreenLoading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <div className="animate-pulse">
        <LogoMark className="h-14 w-14" />
      </div>
      <p className="text-sm font-medium text-muted">Loading MandiKart…</p>
    </div>
  )
}
