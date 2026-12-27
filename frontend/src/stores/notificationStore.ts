import { create } from 'zustand'
import { normalizeApiError } from '../api/client'
import { DEFAULT_MATCH_ID } from '../api/match'
import {
  fetchVapidPublicKey,
  subscribeWicketAlerts,
  unsubscribeWicketAlerts,
} from '../api/notifications'
import {
  buildSubscriptionPayload,
  detectPushSupport,
  isVapidPublicKeyResponse,
  urlBase64ToUint8Array,
} from '../features/notifications/pushUtils'
import type { NotificationUiState } from '../types/notifications'
import { useAuthStore } from './authStore'

interface NotificationStore {
  state: NotificationUiState
  message: string | null
  busy: boolean
  activeEndpoint: string | null
  syncExistingSubscription: () => Promise<void>
  enableAlerts: (matchId?: string) => Promise<boolean>
  disableAlerts: (matchId?: string) => Promise<boolean>
  cleanupOnLogout: (matchId?: string) => Promise<void>
  clearMessage: () => void
}

function resolveBaseState(): NotificationUiState {
  const support = detectPushSupport()
  if (!support.supported) {
    return support.reason === 'insecure_context' ? 'insecure' : 'unsupported'
  }
  if (support.permission === 'denied') {
    return 'denied'
  }
  const isAuthenticated = useAuthStore.getState().status === 'authenticated'
  if (!isAuthenticated) {
    return 'unauthenticated'
  }
  return 'idle'
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  state: resolveBaseState(),
  message: null,
  busy: false,
  activeEndpoint: null,

  syncExistingSubscription: async () => {
    const base = resolveBaseState()
    if (base === 'insecure' || base === 'unsupported' || base === 'denied') {
      set({ state: base, activeEndpoint: null })
      return
    }
    if (base === 'unauthenticated') {
      set({ state: 'unauthenticated', activeEndpoint: null })
      return
    }

    try {
      const registration = await navigator.serviceWorker.getRegistration('/')
      const existing = await registration?.pushManager.getSubscription()
      if (existing) {
        set({ state: 'enabled', activeEndpoint: existing.endpoint, message: null })
      } else {
        set({ state: 'idle', activeEndpoint: null })
      }
    } catch {
      set({ state: 'idle', activeEndpoint: null })
    }
  },

  enableAlerts: async (matchId = DEFAULT_MATCH_ID) => {
    if (get().busy) return false

    const support = detectPushSupport()
    if (!support.supported) {
      set({
        state: support.reason === 'insecure_context' ? 'insecure' : 'unsupported',
        message:
          support.reason === 'insecure_context'
            ? 'Push alerts require HTTPS (or localhost).'
            : 'Wicket push alerts are not supported in this browser.',
      })
      return false
    }

    if (useAuthStore.getState().status !== 'authenticated') {
      set({
        state: 'unauthenticated',
        message: 'Sign in to enable wicket alerts.',
      })
      return false
    }

    if (support.permission === 'denied') {
      set({
        state: 'denied',
        message: 'Notifications are blocked. Allow them in your browser site settings.',
      })
      return false
    }

    set({ busy: true, state: 'subscribing', message: null })

    let createdBrowserSub: PushSubscription | null = null
    try {
      // 1. Check backend push availability & fetch public VAPID key first.
      const keyRes = await fetchVapidPublicKey()
      if (!isVapidPublicKeyResponse(keyRes) || !keyRes.enabled || !keyRes.publicKey) {
        set({
          busy: false,
          state: 'unavailable',
          message: 'Wicket push alerts are temporarily unavailable.',
        })
        return false
      }

      // 2. Request permission strictly in response to this explicit user action.
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission()

      if (permission === 'denied') {
        set({
          busy: false,
          state: 'denied',
          message: 'Notifications were denied. You can re-enable them in your browser settings.',
        })
        return false
      }
      if (permission !== 'granted') {
        set({
          busy: false,
          state: 'idle',
          message: 'Permission request was dismissed.',
        })
        return false
      }

      // 3. Reuse the EXISTING service worker registration — never register a second SW.
      const registration = await navigator.serviceWorker.ready
      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        const applicationServerKey = urlBase64ToUint8Array(keyRes.publicKey)
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        })
        createdBrowserSub = subscription
      }

      const json = subscription.toJSON()
      const payload = buildSubscriptionPayload(
        json.endpoint,
        json.keys?.p256dh,
        json.keys?.auth,
      )
      if (!payload) {
        throw new Error('Could not read push subscription details.')
      }

      // 4. Only mark enabled AFTER backend registration succeeds.
      await subscribeWicketAlerts(matchId, payload)

      set({
        busy: false,
        state: 'enabled',
        activeEndpoint: payload.endpoint,
        message: 'Wicket alerts are enabled for this match.',
      })
      return true
    } catch (err) {
      // Roll back newly created browser subscription if backend registration failed.
      if (createdBrowserSub) {
        await createdBrowserSub.unsubscribe().catch(() => {})
      }

      const normalized = normalizeApiError(err, 'Unable to enable wicket alerts right now.')
      const isUnavailable =
        normalized.status === 404 ||
        normalized.status === 501 ||
        normalized.status === 503 ||
        normalized.status === 401

      set({
        busy: false,
        state: isUnavailable ? 'unavailable' : 'error',
        activeEndpoint: null,
        message: isUnavailable
          ? 'Wicket push alerts are temporarily unavailable.'
          : normalized.message,
      })
      return false
    }
  },

  disableAlerts: async (matchId = DEFAULT_MATCH_ID) => {
    if (get().busy) return false
    set({ busy: true, message: null })

    try {
      const registration = await navigator.serviceWorker.getRegistration('/')
      const subscription = await registration?.pushManager.getSubscription()
      const endpoint = subscription?.endpoint ?? get().activeEndpoint

      if (endpoint && useAuthStore.getState().status === 'authenticated') {
        await unsubscribeWicketAlerts(matchId, { endpoint }).catch(() => {})
      }
      if (subscription) {
        await subscription.unsubscribe().catch(() => {})
      }

      set({
        busy: false,
        state: resolveBaseState(),
        activeEndpoint: null,
        message: 'Wicket alerts disabled.',
      })
      return true
    } catch {
      set({
        busy: false,
        state: 'error',
        message: 'Unable to disable alerts right now.',
      })
      return false
    }
  },

  // Clean up shared browser subscriptions safely on explicit logout.
  cleanupOnLogout: async (matchId = DEFAULT_MATCH_ID) => {
    const endpoint = get().activeEndpoint
    try {
      const registration = await navigator.serviceWorker.getRegistration('/')
      const subscription = await registration?.pushManager.getSubscription()
      const resolvedEndpoint = subscription?.endpoint ?? endpoint
      if (resolvedEndpoint) {
        await unsubscribeWicketAlerts(matchId, { endpoint: resolvedEndpoint }).catch(() => {})
      }
      if (subscription) {
        await subscription.unsubscribe().catch(() => {})
      }
    } catch {
      // Ignore cleanup errors during logout so sign-out always completes cleanly.
    }
    set({
      busy: false,
      activeEndpoint: null,
      state: resolveBaseState(),
      message: null,
    })
  },

  clearMessage: () => set({ message: null }),
}))
