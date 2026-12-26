import { MATCH_API_ENDPOINTS } from '../api/match'
import { isApiBallEvent } from '../features/match/mappers'
import type { SocketConnectionStatus, SyncTransport } from '../types/common'
import type { ApiBallEvent } from '../types/match'

export interface MatchWebSocketCallbacks {
  getCursor: () => number
  onStatusChange: (status: SocketConnectionStatus, transport: SyncTransport, message?: string) => void
  onBall: (ball: ApiBallEvent) => void
  onFallbackPoll: () => Promise<void>
}

export interface MatchWebSocketOptions {
  matchId: string
  callbacks: MatchWebSocketCallbacks
  baseBackoffMs?: number
  maxBackoffMs?: number
  pollIntervalMs?: number
}

const DEFAULT_BASE_BACKOFF_MS = 1000
const DEFAULT_MAX_BACKOFF_MS = 30000
const DEFAULT_POLL_INTERVAL_MS = 4000
const MAX_BACKOFF_EXPONENT = 5
const JITTER_FACTOR = 0.2

export function buildMatchWebSocketUrl(matchId: string, since: number): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const safeSince = Math.max(0, Math.floor(since))
  const path = MATCH_API_ENDPOINTS.wsPath(matchId, safeSince)
  return `${protocol}//${window.location.host}${path}`
}

export function computeBackoffDelay(
  attempt: number,
  baseMs = DEFAULT_BASE_BACKOFF_MS,
  maxMs = DEFAULT_MAX_BACKOFF_MS,
  randomFn: () => number = Math.random,
): number {
  const exponent = Math.min(Math.max(0, attempt), MAX_BACKOFF_EXPONENT)
  const exponential = Math.min(maxMs, baseMs * 2 ** exponent)
  const jitterRange = exponential * JITTER_FACTOR
  const jitter = (randomFn() * 2 - 1) * jitterRange
  return Math.max(250, Math.round(exponential + jitter))
}

/**
 * Reusable native browser WebSocket manager for a single match subscription.
 * - Uses native `WebSocket` only (no STOMP, no Socket.IO).
 * - Guarantees one active socket per manager instance.
 * - Uses generation tokens so stale sockets cannot mutate state or trigger reconnect storms.
 * - Falls back to bounded REST recovery polling when WebSocket cannot connect, honestly
 *   reporting transport='polling' and stopping polling immediately once WS reconnects.
 */
export class MatchWebSocketManager {
  private readonly matchId: string
  private readonly callbacks: MatchWebSocketCallbacks
  private readonly baseBackoffMs: number
  private readonly maxBackoffMs: number
  private readonly pollIntervalMs: number

  private socket: WebSocket | null = null
  private generation = 0
  private active = false
  private reconnectAttempt = 0
  private reconnectTimer: number | null = null
  private pollTimer: number | null = null
  private pollInFlight = false
  private onlineListenerBound = false

  constructor(options: MatchWebSocketOptions) {
    this.matchId = options.matchId
    this.callbacks = options.callbacks
    this.baseBackoffMs = options.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS
    this.maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  }

  start() {
    if (this.active) return
    this.active = true
    this.reconnectAttempt = 0
    this.bindNetworkListeners()

    if (!navigator.onLine) {
      this.callbacks.onStatusChange('OFFLINE', 'none', 'You are offline. Waiting for network connection.')
      return
    }

    this.connect(false)
  }

  stop() {
    this.active = false
    this.generation += 1
    this.clearReconnectTimer()
    this.stopFallbackPolling()
    this.unbindNetworkListeners()
    this.closeCurrentSocket()
  }

  reconnectNow() {
    if (!this.active) return
    this.clearReconnectTimer()
    this.reconnectAttempt = 0
    if (!navigator.onLine) {
      this.callbacks.onStatusChange('OFFLINE', 'none', 'Browser is offline.')
      return
    }
    this.connect(true)
  }

  private connect(isRetry: boolean) {
    if (!this.active) return
    this.clearReconnectTimer()
    this.closeCurrentSocket()

    const currentGen = ++this.generation
    const cursor = this.callbacks.getCursor()
    const url = buildMatchWebSocketUrl(this.matchId, cursor)

    this.callbacks.onStatusChange(
      isRetry ? 'RECONNECTING' : 'CONNECTING',
      this.pollTimer !== null ? 'polling' : 'websocket',
      isRetry
        ? `Reconnecting live stream from seq #${cursor}…`
        : 'Connecting to live stream…',
    )

    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      this.handleFailure(currentGen, 'Unable to open WebSocket connection.')
      return
    }

    this.socket = ws

    ws.onopen = () => {
      if (!this.active || currentGen !== this.generation) {
        ws.close()
        return
      }
      this.reconnectAttempt = 0
      // Real native WebSocket restored: stop any fallback REST polling immediately.
      this.stopFallbackPolling()
      this.callbacks.onStatusChange('LIVE', 'websocket', 'Live WebSocket connected')
    }

    ws.onmessage = (event: MessageEvent<unknown>) => {
      if (!this.active || currentGen !== this.generation) return
      if (typeof event.data !== 'string') return

      let parsed: unknown
      try {
        parsed = JSON.parse(event.data)
      } catch {
        return
      }

      if (isApiBallEvent(parsed)) {
        this.callbacks.onBall(parsed)
      }
    }

    ws.onerror = () => {
      // Browser fires `close` immediately after `error`; handle retry in `onclose`.
      if (!this.active || currentGen !== this.generation) return
    }

    ws.onclose = () => {
      if (!this.active || currentGen !== this.generation) return
      this.socket = null
      this.handleFailure(currentGen, 'Live WebSocket disconnected.')
    }
  }

  private handleFailure(currentGen: number, reason: string) {
    if (!this.active || currentGen !== this.generation) return

    if (!navigator.onLine) {
      this.stopFallbackPolling()
      this.callbacks.onStatusChange('OFFLINE', 'none', 'Network offline. Preserving latest score.')
      return
    }

    const delay = computeBackoffDelay(
      this.reconnectAttempt,
      this.baseBackoffMs,
      this.maxBackoffMs,
    )
    this.reconnectAttempt += 1

    // Start bounded REST recovery polling while WS is unavailable (honestly labelled polling).
    this.startFallbackPolling()

    this.callbacks.onStatusChange(
      'RECONNECTING',
      'polling',
      `${reason} Using REST recovery polling while retrying WebSocket.`,
    )

    this.clearReconnectTimer()
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      if (this.active && currentGen === this.generation) {
        this.connect(true)
      }
    }, delay)
  }

  private startFallbackPolling() {
    if (this.pollTimer !== null || !this.active) return

    const tick = async () => {
      if (!this.active || !navigator.onLine || this.pollInFlight) return
      this.pollInFlight = true
      try {
        await this.callbacks.onFallbackPoll()
      } catch {
        // Polling failure is handled by the store without breaking the retry schedule.
      } finally {
        this.pollInFlight = false
      }
    }

    // Schedule bounded periodic REST polling without overlapping requests.
    this.pollTimer = window.setInterval(() => {
      void tick()
    }, this.pollIntervalMs)
  }

  private stopFallbackPolling() {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private closeCurrentSocket() {
    if (this.socket) {
      const stale = this.socket
      this.socket = null
      stale.onopen = null
      stale.onmessage = null
      stale.onerror = null
      stale.onclose = null
      if (stale.readyState === WebSocket.OPEN || stale.readyState === WebSocket.CONNECTING) {
        stale.close(1000, 'Client closing subscription')
      }
    }
  }

  private handleOnline = () => {
    if (!this.active) return
    this.reconnectNow()
  }

  private handleOffline = () => {
    if (!this.active) return
    this.clearReconnectTimer()
    this.stopFallbackPolling()
    this.closeCurrentSocket()
    this.callbacks.onStatusChange('OFFLINE', 'none', 'Browser offline. Preserving latest score.')
  }

  private bindNetworkListeners() {
    if (this.onlineListenerBound) return
    window.addEventListener('online', this.handleOnline)
    window.addEventListener('offline', this.handleOffline)
    this.onlineListenerBound = true
  }

  private unbindNetworkListeners() {
    if (!this.onlineListenerBound) return
    window.removeEventListener('online', this.handleOnline)
    window.removeEventListener('offline', this.handleOffline)
    this.onlineListenerBound = false
  }
}
