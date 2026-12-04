import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { readStorage, writeStorage } from '../../lib/storage'
import { cn } from '../../lib/utils'

const DEFAULT_DISMISS_KEY = 'sabzi.install-prompt-dismissed.v2'
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

function dismissedRecently(key: string): boolean {
  const dismissedAt = readStorage<number>(key, 0)
  return dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS
}

export function InstallPrompt({
  appName = 'MandiKart',
  description = 'Add the app to your home screen for full-screen ordering.',
  dismissKey = DEFAULT_DISMISS_KEY,
  raised = false,
}: {
  appName?: string
  description?: string
  dismissKey?: string
  raised?: boolean
}) {
  const { canInstall, installed, isIos, install } = useInstallPrompt()
  const [dismissed, setDismissed] = useState(() => dismissedRecently(dismissKey))
  const [ready, setReady] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [installing, setInstalling] = useState(false)

  // Chrome only fires beforeinstallprompt after its own installability checks,
  // so waiting for it hid the card on browsers and networks where the event is
  // delayed or never arrives. Show the card to every visitor who has not
  // installed yet, and fall back to the browser's own install menu.
  const eligible = !installed && !dismissed
  const manual = !canInstall

  useEffect(() => {
    if (!eligible) return
    const timer = window.setTimeout(() => setReady(true), 1200)
    return () => window.clearTimeout(timer)
  }, [eligible])

  if (!eligible || !ready) return null

  const hintVisible = showHint || manual

  function dismiss() {
    writeStorage(dismissKey, Date.now())
    setDismissed(true)
  }

  async function handleInstall() {
    if (installing) return
    if (!canInstall) {
      setShowHint(true)
      dismiss()
      return
    }
    setInstalling(true)
    const outcome = await install()
    setInstalling(false)
    if (outcome === 'accepted') {
      setDismissed(true)
    } else if (outcome === 'unavailable') {
      setShowHint(true)
    }
  }

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 z-50 flex justify-center px-3 md:inset-x-auto md:bottom-4 md:right-4 md:justify-end md:px-0',
        raised
          ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(5rem+env(safe-area-inset-bottom))]',
      )}
    >
      <div
        role="region"
        aria-label={`Install the ${appName} app`}
        className="pointer-events-auto w-full max-w-md rounded-2xl border border-brand-100 bg-white p-3.5 shadow-lift md:w-80"
      >
        <div className="flex items-start gap-3">
          <img src="/pwa-192x192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink">Install {appName}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{description}</p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss install prompt"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-cream hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hintVisible ? (
          <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-cream p-2.5 text-[11px] leading-relaxed text-ink">
            <Share className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
            {isIos ? (
              <span>
                Tap the <strong>Share</strong> button in Safari, then choose{' '}
                <strong>Add to Home Screen</strong>.
              </span>
            ) : (
              <span>
                Open the browser menu (<strong>⋮</strong> or <strong>⋯</strong>) and choose{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>. On a computer,
                use the install icon in the address bar.
              </span>
            )}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleInstall()}
          disabled={installing}
          className="mt-2.5 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 text-xs font-bold text-white transition hover:bg-brand-800 disabled:opacity-70"
        >
          <Download className="h-4 w-4" />
          {installing ? 'Opening install…' : canInstall ? 'Install app' : 'Got it'}
        </button>
      </div>
    </div>
  )
}
