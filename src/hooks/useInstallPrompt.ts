import { useCallback, useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

interface InstallState {
  canInstall: boolean
  installed: boolean
  isIos: boolean
}

declare global {
  interface Window {
    __mandikartInstallPrompt?: BeforeInstallPromptEvent | null
  }
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  )
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false
  const userAgent = window.navigator.userAgent
  const iphoneOrIpad = /iphone|ipad|ipod/i.test(userAgent)
  // iPadOS 13+ reports itself as a Mac, so check for touch support as well.
  const ipadOs = /macintosh/i.test(userAgent) && window.navigator.maxTouchPoints > 1
  return iphoneOrIpad || ipadOs
}

// index.html captures the event before React starts; this is the fallback for
// environments where the inline script did not run.
let deferredPrompt: BeforeInstallPromptEvent | null = null
let installed = isStandalone()
const subscribers = new Set<() => void>()

function currentPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null
  return window.__mandikartInstallPrompt ?? deferredPrompt
}

function notify(): void {
  for (const subscriber of subscribers) subscriber()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    window.__mandikartInstallPrompt = deferredPrompt
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    window.__mandikartInstallPrompt = null
    installed = true
    notify()
  })
  window.addEventListener('mandikart:install-available', notify)
  window.addEventListener('mandikart:installed', () => {
    deferredPrompt = null
    installed = true
    notify()
  })
}

function getState(): InstallState {
  return {
    canInstall: Boolean(currentPrompt()) && !installed,
    installed,
    isIos: !installed && isIosDevice(),
  }
}

export function useInstallPrompt() {
  const [state, setState] = useState<InstallState>(getState)

  useEffect(() => {
    const update = () => setState(getState())
    update()
    subscribers.add(update)
    const refresh = () => update()
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      subscribers.delete(update)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const install = useCallback(async (): Promise<InstallOutcome> => {
    const prompt = currentPrompt()
    if (!prompt) return 'unavailable'

    // The event can only be used once, whether the user accepts or dismisses.
    deferredPrompt = null
    if (typeof window !== 'undefined') window.__mandikartInstallPrompt = null
    try {
      await prompt.prompt()
      // A browser can leave userChoice pending if its install bubble is
      // ignored. Do not leave the button stuck on "Opening install…".
      const choice = await Promise.race([
        prompt.userChoice,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 20_000)),
      ])
      if (!choice) {
        notify()
        return 'unavailable'
      }
      if (choice.outcome === 'accepted') installed = true
      notify()
      return choice.outcome
    } catch {
      notify()
      return 'unavailable'
    }
  }, [])

  return {
    canInstall: state.canInstall,
    installed: state.installed,
    isIos: state.isIos,
    install,
  }
}
