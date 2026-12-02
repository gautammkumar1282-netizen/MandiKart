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

// Chrome fires beforeinstallprompt once, often before React has mounted. Keep a
// single module-level copy of the event so every consumer can reuse it.
let deferredPrompt: BeforeInstallPromptEvent | null = null
let installed = isStandalone()
const subscribers = new Set<() => void>()

function notify(): void {
  for (const subscriber of subscribers) subscriber()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installed = true
    notify()
  })
}

function getState(): InstallState {
  return {
    canInstall: Boolean(deferredPrompt) && !installed,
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
    return () => {
      subscribers.delete(update)
    }
  }, [])

  const install = useCallback(async (): Promise<InstallOutcome> => {
    const prompt = deferredPrompt
    if (!prompt) return 'unavailable'

    // The event can only be used once, whether the user accepts or dismisses.
    deferredPrompt = null
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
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
