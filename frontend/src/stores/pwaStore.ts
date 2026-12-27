import { create } from 'zustand'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface PwaState {
  isOnline: boolean
  isInstalled: boolean
  installPrompt: BeforeInstallPromptEvent | null
  updateAvailable: boolean
  updateDismissed: boolean
  swRegistered: boolean
  initPwaListeners: () => () => void
  registerServiceWorker: () => void
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  applyUpdate: () => void
  dismissUpdate: () => void
}

let waitingWorker: ServiceWorker | null = null
let swRegistrationDone = false
let reloadingForUpdate = false

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone)
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone
}

export const usePwaStore = create<PwaState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isInstalled: detectStandalone(),
  installPrompt: null,
  updateAvailable: false,
  updateDismissed: false,
  swRegistered: false,

  initPwaListeners: () => {
    const handleOnline = () => set({ isOnline: true })
    const handleOffline = () => set({ isOnline: false })

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      set({ installPrompt: event as BeforeInstallPromptEvent })
    }

    const handleAppInstalled = () => {
      set({ isInstalled: true, installPrompt: null })
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  },

  registerServiceWorker: () => {
    if (swRegistrationDone || !import.meta.env.PROD) return
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    swRegistrationDone = true

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForUpdate) {
        reloadingForUpdate = false
        window.location.reload()
      }
    })

    const doRegister = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((registration) => {
          set({ swRegistered: true })

          if (registration.waiting) {
            waitingWorker = registration.waiting
            set({ updateAvailable: true, updateDismissed: false })
          }

          registration.addEventListener('updatefound', () => {
            const installing = registration.installing
            if (!installing) return
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorker = installing
                set({ updateAvailable: true, updateDismissed: false })
              }
            })
          })
        })
        .catch(() => {
          // Silently continue without SW if registration fails in restricted environments.
        })
    }

    if (document.readyState === 'complete') {
      doRegister()
    } else {
      window.addEventListener('load', doRegister, { once: true })
    }
  },

  promptInstall: async () => {
    const promptEvent = get().installPrompt
    if (!promptEvent) return 'unavailable'
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      set({ installPrompt: null, isInstalled: true })
    } else {
      set({ installPrompt: null })
    }
    return choice.outcome
  },

  applyUpdate: () => {
    if (!waitingWorker) return
    reloadingForUpdate = true
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  },

  dismissUpdate: () => set({ updateDismissed: true }),
}))
