export interface ApiErrorResponse {
  status: number
  message: string
}

export interface NormalizedApiError {
  status: number | null
  message: string
  isNetworkError: boolean
}

export type HealthStatus = 'checking' | 'online' | 'offline'

export type SocketConnectionStatus =
  | 'CONNECTING'
  | 'LIVE'
  | 'RECONNECTING'
  | 'OFFLINE'
  | 'ERROR'

export type SyncTransport = 'websocket' | 'polling' | 'none'
