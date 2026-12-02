import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'link'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900 disabled:bg-brand-700/50',
  secondary:
    'border border-line bg-white text-ink shadow-sm hover:border-brand-300 hover:bg-brand-50 disabled:text-muted/70',
  soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100 disabled:text-brand-800/50',
  ghost: 'text-ink hover:bg-cream disabled:text-muted/60',
  danger: 'bg-tomato text-white shadow-sm hover:bg-[#c74722] disabled:bg-tomato/50',
  link: 'h-auto rounded-none p-0 text-brand-700 underline-offset-4 hover:underline disabled:text-muted',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 gap-1.5 rounded-xl px-3 text-xs font-semibold',
  md: 'min-h-11 gap-2 rounded-xl px-4 text-sm font-semibold',
  lg: 'min-h-12 gap-2 rounded-2xl px-6 text-sm font-semibold',
  icon: 'h-11 w-11 rounded-xl',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex select-none items-center justify-center transition-colors disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
})
