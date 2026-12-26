import { create } from 'zustand'
import { normalizeApiError } from '../api/client'
import { checkHealth } from '../api/health'
import {
  DEFAULT_MATCH_ID,
  fetchBallsSince,
  fetchMatches,
  fetchMatchScorecard,
} from '../api/match'
import {
  applyBallEvent,
  applyReplayBatch,
  applyScorecardSnapshot,
  createInitialSyncState,
  type LiveMatchSyncState,
} from '../features/match/liveSync'
import { isApiScorecardResponse, mapAnnouncementText } from '../features/match/mappers'
import { MatchWebSocketManager } from '../services/matchWebSocket'
import type { HealthStatus, SocketConnectionStatus, SyncTransport } from '../types/common'
import type {
  ApiBallEvent,
  ApiMatchSummary,
  DeliveryFlashKind,
} from '../types/match'

interface HealthState {
  healthStatus: HealthStatus
  lastCheckedAt: string | null
  checkBackendHealth: (signal?: AbortSignal) => Promise<void>
}

export const useHealthStore = create<HealthState>((set) => ({
  healthStatus: 'checking',
  lastCheckedAt: null,

  checkBackendHealth: async (signal) => {
    set({ healthStatus: 'checking' })
    try {
      const ok = await checkHealth(signal)
      if (!signal?.aborted) {
        set({
          healthStatus: ok ? 'online' : 'offline',
          lastCheckedAt: new Date().toISOString(),
        })
      }
    } catch {
      if (!signal?.aborted) {
        set({
          healthStatus: 'offline',
          lastCheckedAt: new Date().toISOString(),
        })
      }
    }
  },
}))

interface MatchLiveState {
  sync: LiveMatchSyncState
  matchesList: ApiMatchSummary[]
  initialLoading: boolean
  refreshing: boolean
  error: string | null
  connectionStatus: SocketConnectionStatus
  connectionTransport: SyncTransport
  connectionMessage: string | null
  liveAnnouncement: string
  flash: DeliveryFlashKind
  flashKey: number
  acquireSubscription: (matchId?: string) => () => void
  retry: (matchId?: string) => Promise<void>
  loadMatches: () => Promise<void>
}

const SCORECARD_COALESCE_MS = 1200
const FLASH_DURATION_MS = 1100
const STRICT_MODE_TEARDOWN_MS = 150

let wsManager: MatchWebSocketManager | null = null
let activeMatchId: string | null = null
let subscriberCount = 0
let teardownTimer: number | null = null
let refreshTimer: number | null = null
let flashTimer: number | null = null
let replayInFlight = false
let refreshInFlight = false
let snapshotRequestId = 0

function clearTimers() {
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer)
    refreshTimer = null
  }
  if (flashTimer !== null) {
    window.clearTimeout(flashTimer)
    flashTimer = null
  }
}

function stopSocketAndTimers() {
  clearTimers()
  if (wsManager) {
    wsManager.stop()
    wsManager = null
  }
  activeMatchId = null
}

export const useMatchStore = create<MatchLiveState>((set, get) => {
  const triggerFlash = (flash: DeliveryFlashKind) => {
    if (!flash) return
    if (flashTimer !== null) {
      window.clearTimeout(flashTimer)
    }
    set((state) => ({ flash, flashKey: state.flashKey + 1 }))
    flashTimer = window.setTimeout(() => {
      flashTimer = null
      set({ flash: null })
    }, FLASH_DURATION_MS)
  }

  const refreshScorecardNow = async (matchId: string) => {
    if (refreshInFlight) return
    refreshInFlight = true
    set({ refreshing: true })
    try {
      const scorecard = await fetchMatchScorecard(matchId)
      if (activeMatchId !== matchId || !isApiScorecardResponse(scorecard)) return
      const result = applyScorecardSnapshot(get().sync, scorecard)
      if (result.applied) {
        set({ sync: result.state, error: null })
      }
    } catch {
      // Preserve existing live state during transient refresh failures.
    } finally {
      refreshInFlight = false
      set({ refreshing: false })
    }
  }

  const scheduleScorecardRefresh = (matchId: string, immediate = false) => {
    if (immediate) {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer)
        refreshTimer = null
      }
      void refreshScorecardNow(matchId)
      return
    }
    if (refreshTimer !== null) return
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null
      void refreshScorecardNow(matchId)
    }, SCORECARD_COALESCE_MS)
  }

  const triggerGapReplay = async (matchId: string, since: number) => {
    if (replayInFlight) return
    replayInFlight = true
    try {
      const balls = await fetchBallsSince(matchId, since)
      if (activeMatchId !== matchId) return
      const result = applyReplayBatch(get().sync, balls)
      set({ sync: result.state })
      if (result.appliedCount > 0) {
        if (result.lastAppliedBall) {
          set({ liveAnnouncement: mapAnnouncementText(result.lastAppliedBall) })
          triggerFlash(result.flash)
        }
        scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
      }
      if (result.needsReplay && result.missingSince !== null && result.missingSince > since) {
        // Still behind after partial page: continue sequentially on next tick.
        window.setTimeout(() => {
          void triggerGapReplay(matchId, result.missingSince!)
        }, 300)
      }
    } catch {
      // Leave cursor untouched so the next reconnect/poll retries safely.
    } finally {
      replayInFlight = false
    }
  }

  const handleIncomingBall = (matchId: string, ball: ApiBallEvent) => {
    const result = applyBallEvent(get().sync, ball)
    if (result.outcome === 'duplicate' || result.outcome === 'wrong_match') {
      return
    }

    set({ sync: result.state })

    if (result.outcome === 'gap' && result.missingSince !== null) {
      void triggerGapReplay(matchId, result.missingSince)
      return
    }

    if (result.appliedCount > 0 && result.lastAppliedBall) {
      set({ liveAnnouncement: mapAnnouncementText(result.lastAppliedBall) })
      triggerFlash(result.flash)
      scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
    }
  }

  const handleFallbackPoll = async (matchId: string) => {
    const cursor = get().sync.lastSeq
    if (!get().sync.hasSnapshot) {
      await refreshScorecardNow(matchId)
      return
    }
    const balls = await fetchBallsSince(matchId, cursor)
    if (activeMatchId !== matchId) return

    if (balls.length > 0) {
      const result = applyReplayBatch(get().sync, balls)
      set({ sync: result.state })
      if (result.appliedCount > 0 && result.lastAppliedBall) {
        set({ liveAnnouncement: mapAnnouncementText(result.lastAppliedBall) })
        triggerFlash(result.flash)
        scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
      }
    } else {
      // Periodically keep scorecard metadata (status/result/participants) consistent during polling.
      await refreshScorecardNow(matchId)
    }
  }

  const ensureWebSocketStarted = (matchId: string) => {
    if (wsManager && activeMatchId === matchId) return
    if (wsManager) {
      wsManager.stop()
      wsManager = null
    }
    activeMatchId = matchId
    wsManager = new MatchWebSocketManager({
      matchId,
      callbacks: {
        getCursor: () => get().sync.lastSeq,
        onStatusChange: (status, transport, message) => {
          set({
            connectionStatus: status,
            connectionTransport: transport,
            connectionMessage: message ?? null,
          })
        },
        onBall: (ball) => handleIncomingBall(matchId, ball),
        onFallbackPoll: () => handleFallbackPoll(matchId),
      },
    })
    wsManager.start()
  }

  const loadSnapshotAndConnect = async (matchId: string) => {
    const reqId = ++snapshotRequestId
    const isFreshMatch = get().sync.matchId !== matchId

    if (isFreshMatch) {
      stopSocketAndTimers()
      set({
        sync: createInitialSyncState(matchId),
        initialLoading: true,
        error: null,
        connectionStatus: 'CONNECTING',
        connectionTransport: 'none',
        connectionMessage: 'Loading match snapshot…',
      })
    } else if (!get().sync.hasSnapshot) {
      set({
        initialLoading: true,
        error: null,
        connectionStatus: 'CONNECTING',
        connectionMessage: 'Loading match snapshot…',
      })
    }

    try {
      const scorecard = await fetchMatchScorecard(matchId)
      if (reqId !== snapshotRequestId) return
      if (!isApiScorecardResponse(scorecard)) {
        throw new Error('Unexpected scorecard response format from server.')
      }

      const applied = applyScorecardSnapshot(get().sync, scorecard)
      set({
        sync: applied.state,
        initialLoading: false,
        error: null,
      })

      if (subscriberCount > 0) {
        ensureWebSocketStarted(matchId)
      }
    } catch (err) {
      if (reqId !== snapshotRequestId) return
      const normalized = normalizeApiError(err, 'Unable to load match data.')
      const isOffline = !navigator.onLine || normalized.isNetworkError
      set({
        initialLoading: false,
        error: normalized.message,
        connectionStatus: isOffline ? 'OFFLINE' : 'ERROR',
        connectionTransport: 'none',
        connectionMessage: normalized.message,
      })
    }
  }

  return {
    sync: createInitialSyncState(DEFAULT_MATCH_ID),
    matchesList: [],
    initialLoading: false,
    refreshing: false,
    error: null,
    connectionStatus: 'CONNECTING',
    connectionTransport: 'none',
    connectionMessage: null,
    liveAnnouncement: '',
    flash: null,
    flashKey: 0,

    acquireSubscription: (matchId = DEFAULT_MATCH_ID) => {
      if (teardownTimer !== null) {
        window.clearTimeout(teardownTimer)
        teardownTimer = null
      }
      subscriberCount += 1

      if (activeMatchId !== matchId || !get().sync.hasSnapshot) {
        activeMatchId = matchId
        void loadSnapshotAndConnect(matchId)
      } else {
        ensureWebSocketStarted(matchId)
      }

      return () => {
        subscriberCount = Math.max(0, subscriberCount - 1)
        if (subscriberCount === 0) {
          // Small delay prevents socket churn during React StrictMode double mount.
          teardownTimer = window.setTimeout(() => {
            teardownTimer = null
            if (subscriberCount === 0) {
              stopSocketAndTimers()
            }
          }, STRICT_MODE_TEARDOWN_MS)
        }
      }
    },

    retry: async (matchId = DEFAULT_MATCH_ID) => {
      if (wsManager && activeMatchId === matchId && get().sync.hasSnapshot) {
        wsManager.reconnectNow()
        await refreshScorecardNow(matchId)
        return
      }
      await loadSnapshotAndConnect(matchId)
    },

    loadMatches: async () => {
      try {
        const list = await fetchMatches()
        set({ matchesList: list })
      } catch {
        // Non-blocking supplementary call.
      }
    },
  }
})
