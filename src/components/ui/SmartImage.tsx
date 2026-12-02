import { useState, type ImgHTMLAttributes } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SmartImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallbackLabel?: string
}

export function SmartImage({
  src,
  alt,
  className,
  fallbackLabel = 'Image unavailable',
  ...props
}: SmartImageProps) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div
        role="img"
        aria-label={fallbackLabel}
        className={cn(
          'flex items-center justify-center bg-cream text-muted',
          className,
        )}
      >
        <ImageOff className="h-6 w-6" aria-hidden="true" />
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      {...props}
    />
  )
}
