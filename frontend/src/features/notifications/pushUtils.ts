import type {
  PushSubscribePayload,
  PushSupportResult,
  VapidPublicKeyResponse,
  WicketPushPayload,
} from '../../types/notifications.ts'

export interface PushEnvironment {
  isSecureContext: boolean
  hasServiceWorker: boolean
  hasPushManager: boolean
  hasNotification: boolean
  permission?: NotificationPermission
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function getBrowserPushEnvironment(): PushEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isSecureContext: false,
      hasServiceWorker: false,
      hasPushManager: false,
      hasNotification: false,
    }
  }
  return {
    isSecureContext: Boolean(window.isSecureContext),
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
    hasNotification: 'Notification' in window,
    permission: 'Notification' in window ? window.Notification.permission : undefined,
  }
}

export function detectPushSupport(env: PushEnvironment = getBrowserPushEnvironment()): PushSupportResult {
  if (!env.isSecureContext) {
    return {
      supported: false,
      reason: 'insecure_context',
      permission: env.permission ?? 'unsupported',
    }
  }
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) {
    return {
      supported: false,
      reason: 'unsupported_browser',
      permission: 'unsupported',
    }
  }
  return {
    supported: true,
    reason: 'ok',
    permission: env.permission ?? 'default',
  }
}

export function isVapidPublicKeyResponse(value: unknown): value is VapidPublicKeyResponse {
  if (!isRecord(value)) return false
  if (typeof value.enabled !== 'boolean') return false
  if (value.publicKey !== undefined && value.publicKey !== null && typeof value.publicKey !== 'string') {
    return false
  }
  return true
}

/**
 * Converts a Base64URL-encoded VAPID public key into a Uint8Array backed by an ArrayBuffer
 * for `pushManager.subscribe({ applicationServerKey })`.
 */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const trimmed = base64Url.trim()
  if (!trimmed || !/^[A-Za-z0-9_-]+={0,2}$/.test(trimmed)) {
    throw new Error('Invalid VAPID public key format.')
  }
  const padding = '='.repeat((4 - (trimmed.length % 4)) % 4)
  const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64)
  const buffer = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function buildSubscriptionPayload(
  endpoint: string | undefined | null,
  p256dh: string | undefined | null,
  auth: string | undefined | null,
): PushSubscribePayload | null {
  if (!endpoint || !endpoint.startsWith('https://')) return null
  if (!p256dh || !auth) return null
  return {
    endpoint,
    keys: {
      p256dh,
      auth,
    },
  }
}

export function isWicketPushPayload(value: unknown): value is WicketPushPayload {
  if (!isRecord(value)) return false
  if (value.type !== 'wicket') return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (typeof value.title !== 'string' || value.title.trim().length === 0) return false
  if (typeof value.body !== 'string' || value.body.trim().length === 0) return false
  if (typeof value.tag !== 'string' || value.tag.trim().length === 0) return false
  if (value.url !== undefined && typeof value.url !== 'string') return false
  return true
}

/**
 * Allows only trusted same-origin application URLs when handling notification clicks.
 */
export function resolveSafeNotificationUrl(
  rawUrl: string | undefined,
  appOrigin: string,
): string {
  const fallback = `${appOrigin}/`
  if (!rawUrl || !rawUrl.trim()) return fallback
  const trimmed = rawUrl.trim()
  if (trimmed.startsWith('//')) return fallback
  try {
    const resolved = new URL(trimmed, appOrigin)
    if (resolved.origin !== appOrigin) return fallback
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return fallback
    return resolved.toString()
  } catch {
    return fallback
  }
}

export function trackWicketTag(
  seenTags: Set<string>,
  tag: string,
  maxSize = 50,
): boolean {
  if (seenTags.has(tag)) return false
  seenTags.add(tag)
  if (seenTags.size > maxSize) {
    const oldest = seenTags.values().next().value
    if (oldest !== undefined) seenTags.delete(oldest)
  }
  return true
}
