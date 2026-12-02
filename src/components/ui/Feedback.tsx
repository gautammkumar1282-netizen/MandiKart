import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './Button'
import { Modal } from './Modal'

type ToastTone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ConfirmOptions {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
}

interface FeedbackContextValue {
  toast: {
    success: (message: string) => void
    error: (message: string) => void
    info: (message: string) => void
  }
  confirm: (options: ConfirmOptions) => Promise<boolean>
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

let toastSequence = 0

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef<number[]>([])
  const [confirmOptions, setConfirmOptions] = useState<ConfirmOptions | null>(null)
  const confirmResolver = useRef<((value: boolean) => void) | null>(null)

  useEffect(() => {
    const activeTimers = timers.current
    return () => {
      activeTimers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  const removeToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const pushToast = useCallback(
    (message: string, tone: ToastTone) => {
      const id = ++toastSequence
      setToasts((current) => [...current.slice(-2), { id, message, tone }])
      const timer = window.setTimeout(() => removeToast(id), 4200)
      timers.current.push(timer)
    },
    [removeToast],
  )

  const toast = useMemo(
    () => ({
      success: (message: string) => pushToast(message, 'success'),
      error: (message: string) => pushToast(message, 'error'),
      info: (message: string) => pushToast(message, 'info'),
    }),
    [pushToast],
  )

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve
      setConfirmOptions(options)
    })
  }, [])

  const settleConfirm = useCallback((value: boolean) => {
    confirmResolver.current?.(value)
    confirmResolver.current = null
    setConfirmOptions(null)
  }, [])

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      <div
        className="pointer-events-none fixed inset-x-4 bottom-24 z-[95] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => {
          const Icon =
            item.tone === 'success' ? CheckCircle2 : item.tone === 'error' ? AlertCircle : Info
          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border bg-white px-3.5 py-3 text-sm shadow-lift',
                item.tone === 'error'
                  ? 'border-red-200'
                  : item.tone === 'success'
                    ? 'border-brand-200'
                    : 'border-line',
              )}
              role={item.tone === 'error' ? 'alert' : 'status'}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  item.tone === 'error'
                    ? 'text-tomato'
                    : item.tone === 'success'
                      ? 'text-brand-700'
                      : 'text-sky-700',
                )}
                aria-hidden="true"
              />
              <p className="flex-1 leading-snug text-ink">{item.message}</p>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="-mr-1 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-cream hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>

      <Modal
        open={Boolean(confirmOptions)}
        onClose={() => settleConfirm(false)}
        title={confirmOptions?.title ?? 'Please confirm'}
        description={confirmOptions?.description}
        size="sm"
        closeLabel="Cancel"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => settleConfirm(false)}>
              {confirmOptions?.cancelLabel ?? 'Cancel'}
            </Button>
            <Button
              variant={confirmOptions?.tone === 'danger' ? 'danger' : 'primary'}
              onClick={() => settleConfirm(true)}
            >
              {confirmOptions?.confirmLabel ?? 'Continue'}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {confirmOptions?.tone === 'danger'
            ? 'This action changes stored data. It cannot be undone.'
            : 'Review the details before continuing.'}
        </p>
      </Modal>
    </FeedbackContext.Provider>
  )
}

export function useFeedback(): FeedbackContextValue {
  const context = useContext(FeedbackContext)
  if (!context) throw new Error('useFeedback must be used inside FeedbackProvider')
  return context
}
