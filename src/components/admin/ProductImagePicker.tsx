import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ImageIcon, Loader2, UploadCloud } from 'lucide-react'
import { Select } from '../ui/Input'
import {
  PRODUCT_IMAGE_ACCEPT,
  PRODUCT_IMAGE_MAX_BYTES,
  uploadProductImage,
  validateProductImage,
} from '../../services/productImages'
import { cn } from '../../lib/utils'

interface ProductImagePickerProps {
  value: string
  onChange: (url: string) => void
  nameHint: string
  error?: string
  presets: { value: string; label: string }[]
  onUploaded?: () => void
  onBusyChange?: (busy: boolean) => void
}

const maxSizeLabel = `${Math.round(PRODUCT_IMAGE_MAX_BYTES / (1024 * 1024))} MB`

export function ProductImagePicker({
  value,
  onChange,
  nameHint,
  error,
  presets,
  onUploaded,
  onBusyChange,
}: ProductImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const isPreset = presets.some((option) => option.value === value)

  async function handleFile(file: File | undefined) {
    if (!file || uploading) return
    setUploadError(null)

    const problem = validateProductImage(file)
    if (problem) {
      setUploadError(problem)
      return
    }

    setUploading(true)
    onBusyChange?.(true)
    try {
      const url = await uploadProductImage(file, nameHint)
      onChange(url)
      onUploaded?.()
    } catch (uploadFailure) {
      setUploadError(
        uploadFailure instanceof Error ? uploadFailure.message : 'The photo could not be uploaded.',
      )
    } finally {
      setUploading(false)
      onBusyChange?.(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    void handleFile(event.dataTransfer.files[0])
  }

  function openPicker() {
    if (!uploading) inputRef.current?.click()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  const message = uploadError ?? error

  return (
    <div className="space-y-3 sm:col-span-2">
      <div>
        <p className="text-xs font-semibold text-ink">
          Product photo <span className="ml-0.5 text-tomato">*</span>
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Drag a photo here or choose one from your device. JPEG, PNG, WebP, AVIF or GIF up to {maxSizeLabel}.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload product photo"
          aria-busy={uploading}
          onClick={openPicker}
          onKeyDown={handleKeyDown}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex min-h-24 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-4 text-center outline-none transition focus-visible:ring-4 focus-visible:ring-brand-500/10',
            dragging
              ? 'border-brand-500 bg-brand-50'
              : 'border-line bg-cream/40 hover:border-brand-300 hover:bg-brand-50/40',
            uploading && 'cursor-wait opacity-80',
          )}
        >
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-brand-700" aria-hidden="true" />
          ) : (
            <UploadCloud className="h-5 w-5 text-brand-700" aria-hidden="true" />
          )}
          <p className="text-xs font-semibold text-ink">
            {uploading ? 'Uploading photo…' : dragging ? 'Drop to upload' : 'Drop a photo or browse'}
          </p>
          <p className="text-[10px] text-muted">Saved to the public products bucket</p>
          <input
            ref={inputRef}
            type="file"
            accept={PRODUCT_IMAGE_ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </div>

        <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl border border-line bg-cream sm:w-32">
          {value ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-muted">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
            Preview
          </span>
        </div>
      </div>

      {message ? (
        <p className="text-xs font-medium text-tomato" role="alert">
          {message}
        </p>
      ) : null}

      <Select
        label="Or use a stock photo"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {isPreset ? null : <option value={value}>Uploaded photo</option>}
        {presets.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>

      {value ? (
        <p className="truncate text-[10px] text-muted" title={value}>
          {value}
        </p>
      ) : null}
    </div>
  )
}
