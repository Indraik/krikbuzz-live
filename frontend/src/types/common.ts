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
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable'
