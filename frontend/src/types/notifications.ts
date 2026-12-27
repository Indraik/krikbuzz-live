export interface VapidPublicKeyResponse {
  enabled: boolean
  publicKey: string | null
}

export interface PushSubscriptionKeys {
  p256dh: string
  auth: string
}

export interface PushSubscribePayload {
  endpoint: string
  keys: PushSubscriptionKeys
}

export interface PushUnsubscribePayload {
  endpoint: string
}

export interface WicketPushPayload {
  type: 'wicket'
  matchId: string
  sessionId?: number
  seq?: number
  title: string
  body: string
  url?: string
  tag: string
}

export type NotificationUiState =
  | 'unsupported'
  | 'insecure'
  | 'unauthenticated'
  | 'unavailable'
  | 'denied'
  | 'idle'
  | 'subscribing'
  | 'enabled'
  | 'error'

export interface PushSupportResult {
  supported: boolean
  reason: 'ok' | 'insecure_context' | 'unsupported_browser'
  permission: NotificationPermission | 'unsupported'
}
