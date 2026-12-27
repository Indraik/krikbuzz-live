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
import { loadOfflineScorecard, saveOfflineScorecard } from '../services/offlineScorecardDb'
import type { HealthStatus, SocketConnectionStatus, SyncTransport } from '../types/common'
import type {
  ApiBallEvent,
  ApiMatchSummary,
  DeliveryFlashKind,
} from '../types/match'
import { makeCommentaryKey } from '../features/ask/mappers'
import { useAiStore } from './aiStore'
import { useAuthStore } from './authStore'
import { useChatStore } from './chatStore'
import { useLeaderboardStore } from './leaderboardStore'
import { usePredictionStore } from './predictionStore'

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
  isOfflineSnapshot: boolean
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

// Fast coalesce keeps player stats closely synced with live team score while merging bursts.
const SCORECARD_COALESCE_MS = 100
const PREDICTION_COALESCE_MS = 400
const FLASH_DURATION_MS = 1100
const STRICT_MODE_TEARDOWN_MS = 150

let wsManager: MatchWebSocketManager | null = null
let activeMatchId: string | null = null
let subscriberCount = 0
let teardownTimer: number | null = null
let refreshTimer: number | null = null
let predictionRefreshTimer: number | null = null
let flashTimer: number | null = null
let replayInFlight = false
let refreshInFlight = false
let refreshQueued = false
let snapshotRequestId = 0

function clearTimers() {
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer)
    refreshTimer = null
  }
  if (predictionRefreshTimer !== null) {
    window.clearTimeout(predictionRefreshTimer)
    predictionRefreshTimer = null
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
  refreshQueued = false
}

function collectKnownBallKeys(feedBalls: ApiBallEvent[], recentBalls: ApiBallEvent[]): Set<string> {
  const keys = new Set<string>()
  for (const b of feedBalls) keys.add(makeCommentaryKey(b.sessionId, b.seq))
  for (const b of recentBalls) keys.add(makeCommentaryKey(b.sessionId, b.seq))
  return keys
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

  const schedulePredictionRefresh = (matchId: string) => {
    if (useAuthStore.getState().status !== 'authenticated') return
    if (predictionRefreshTimer !== null) return
    predictionRefreshTimer = window.setTimeout(() => {
      predictionRefreshTimer = null
      void usePredictionStore.getState().loadMyPredictions(matchId)
    }, PREDICTION_COALESCE_MS)
  }

  const refreshScorecardNow = async (matchId: string) => {
    // Queue a trailing refresh instead of dropping updates when a fetch is already in flight.
    if (refreshInFlight) {
      refreshQueued = true
      return
    }
    refreshInFlight = true
    refreshQueued = false
    set({ refreshing: true })
    try {
      const scorecard = await fetchMatchScorecard(matchId)
      if (activeMatchId !== matchId || !isApiScorecardResponse(scorecard)) return
      const result = applyScorecardSnapshot(get().sync, scorecard)
      if (result.applied) {
        set({ sync: result.state, error: null, isOfflineSnapshot: false })
        void saveOfflineScorecard(scorecard)
      }
    } catch {
      // Preserve existing live state during transient refresh failures.
    } finally {
      refreshInFlight = false
      set({ refreshing: false })
      if (refreshQueued && activeMatchId === matchId) {
        refreshQueued = false
        void refreshScorecardNow(matchId)
      }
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

  const handleTransitionSideEffects = (
    matchId: string,
    prevOver: number | null,
    nextBall: ApiBallEvent,
    sessionChanged: boolean,
    inningsChanged: boolean,
  ) => {
    const syncState = get().sync
    const knownKeys = collectKnownBallKeys(syncState.feedBalls, syncState.recentBalls)
    useAiStore.getState().syncSession(matchId, nextBall.sessionId)
    useAiStore.getState().promotePending(knownKeys)

    if (sessionChanged) {
      useLeaderboardStore.getState().resetForSession(matchId, nextBall.sessionId)
      void useLeaderboardStore.getState().loadLeaderboard(matchId)
      schedulePredictionRefresh(matchId)
      return
    }
    const overChanged = prevOver !== null && prevOver !== nextBall.over
    if (inningsChanged) {
      void useAiStore.getState().loadSummary(matchId, 1, nextBall.sessionId)
      schedulePredictionRefresh(matchId)
    } else if (overChanged) {
      schedulePredictionRefresh(matchId)
    }
  }

  const triggerGapReplay = async (matchId: string, since: number) => {
    if (replayInFlight) return
    replayInFlight = true
    try {
      const balls = await fetchBallsSince(matchId, since)
      if (activeMatchId !== matchId) return
      const prevFeed = get().sync.feedBalls
      const prevOver = prevFeed.length > 0 ? prevFeed[0].over : null

      const result = applyReplayBatch(get().sync, balls)
      set({ sync: result.state })
      if (result.appliedCount > 0 && result.lastAppliedBall) {
        set({ liveAnnouncement: mapAnnouncementText(result.lastAppliedBall) })
        triggerFlash(result.flash)
        scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
        handleTransitionSideEffects(
          matchId,
          prevOver,
          result.lastAppliedBall,
          result.state.sessionChanged,
          result.state.inningsChanged,
        )
      }
      if (result.needsReplay && result.missingSince !== null && result.missingSince > since) {
        window.setTimeout(() => {
          void triggerGapReplay(matchId, result.missingSince!)
        }, 300)
      }
    } catch {
      // Leave cursor untouched so next reconnect/poll retries safely.
    } finally {
      replayInFlight = false
    }
  }

  const handleIncomingBall = (matchId: string, ball: ApiBallEvent) => {
    const prevFeed = get().sync.feedBalls
    const prevOver = prevFeed.length > 0 ? prevFeed[0].over : null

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
      // Refresh scorecard promptly so individual batter/bowler figures stay aligned with team score.
      scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
      handleTransitionSideEffects(
        matchId,
        prevOver,
        result.lastAppliedBall,
        result.state.sessionChanged,
        result.state.inningsChanged,
      )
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
      const prevFeed = get().sync.feedBalls
      const prevOver = prevFeed.length > 0 ? prevFeed[0].over : null
      const result = applyReplayBatch(get().sync, balls)
      set({ sync: result.state })
      if (result.appliedCount > 0 && result.lastAppliedBall) {
        set({ liveAnnouncement: mapAnnouncementText(result.lastAppliedBall) })
        triggerFlash(result.flash)
        scheduleScorecardRefresh(matchId, result.needsScorecardRefresh)
        handleTransitionSideEffects(
          matchId,
          prevOver,
          result.lastAppliedBall,
          result.state.sessionChanged,
          result.state.inningsChanged,
        )
      }
    } else {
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
        onLeaderboard: (event) => {
          const applied = useLeaderboardStore.getState().handleWsEvent(event, matchId)
          if (applied) {
            schedulePredictionRefresh(matchId)
          }
        },
        onChat: (event) => {
          useChatStore.getState().handleWsEvent(event, matchId)
        },
        onCommentary: (event) => {
          const syncState = get().sync
          const knownKeys = collectKnownBallKeys(syncState.feedBalls, syncState.recentBalls)
          useAiStore.getState().handleCommentaryWs(event, knownKeys, matchId)
        },
        onInningsSummary: (event) => {
          useAiStore.getState().handleSummaryWs(event, matchId)
        },
        onReconnectOpen: () => {
          const syncState = get().sync
          const knownKeys = collectKnownBallKeys(syncState.feedBalls, syncState.recentBalls)
          void useLeaderboardStore.getState().loadLeaderboard(matchId)
          void useChatStore.getState().loadHistory(matchId)
          void useAiStore.getState().loadCommentary(matchId, knownKeys, syncState.lastSeq)
          schedulePredictionRefresh(matchId)
        },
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
        connectionMessage: 'Loading match…',
      })
    } else if (!get().sync.hasSnapshot) {
      set({
        initialLoading: true,
        error: null,
        connectionStatus: 'CONNECTING',
        connectionMessage: 'Loading match…',
      })
    }

    void useLeaderboardStore.getState().loadLeaderboard(matchId)
    void useChatStore.getState().loadHistory(matchId)
    if (useAuthStore.getState().status === 'authenticated') {
      void usePredictionStore.getState().loadMyPredictions(matchId)
    }

    try {
      const scorecard = await fetchMatchScorecard(matchId)
      if (reqId !== snapshotRequestId) return
      if (!isApiScorecardResponse(scorecard)) {
        throw new Error('Unable to read match data.')
      }

      const applied = applyScorecardSnapshot(get().sync, scorecard)
      set({
        sync: applied.state,
        initialLoading: false,
        isOfflineSnapshot: false,
        error: null,
      })
      void saveOfflineScorecard(scorecard)

      const knownKeys = collectKnownBallKeys(applied.state.feedBalls, applied.state.recentBalls)
      useAiStore.getState().syncSession(matchId, scorecard.match.sessionId)
      useAiStore.getState().promotePending(knownKeys)
      void useAiStore.getState().loadCommentary(matchId, knownKeys, scorecard.lastSeq)
      if (scorecard.match.innings >= 2 || scorecard.match.status === 'COMPLETED') {
        void useAiStore.getState().loadSummary(matchId, 1, scorecard.match.sessionId)
      }
      if (scorecard.match.status === 'COMPLETED' && scorecard.match.innings >= 2) {
        void useAiStore.getState().loadSummary(matchId, 2, scorecard.match.sessionId)
      }

      if (subscriberCount > 0) {
        ensureWebSocketStarted(matchId)
      }
    } catch (err) {
      if (reqId !== snapshotRequestId) return
      const normalized = normalizeApiError(err, 'Unable to load match data right now.')
      const isOffline = !navigator.onLine || normalized.isNetworkError

      // Fall back to verified IndexedDB public scorecard when offline / unreachable.
      if (isOffline && !get().sync.hasSnapshot) {
        const cached = await loadOfflineScorecard(matchId)
        if (reqId !== snapshotRequestId) return
        if (cached && isApiScorecardResponse(cached.scorecard)) {
          const restored = applyScorecardSnapshot(get().sync, cached.scorecard, cached.savedAt)
          set({
            sync: { ...restored.state, lastUpdatedAt: cached.savedAt },
            initialLoading: false,
            isOfflineSnapshot: true,
            error: null,
            connectionStatus: 'OFFLINE',
            connectionTransport: 'none',
            connectionMessage: "You're offline. Showing the last saved score.",
          })
          return
        }
      }

      set({
        initialLoading: false,
        isOfflineSnapshot: false,
        error: isOffline
          ? "You're offline and no saved scorecard is available yet. Connect once to save it."
          : normalized.message,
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
    isOfflineSnapshot: false,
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
      void useLeaderboardStore.getState().loadLeaderboard(matchId)
      void useChatStore.getState().loadHistory(matchId)
      if (useAuthStore.getState().status === 'authenticated') {
        void usePredictionStore.getState().loadMyPredictions(matchId)
      }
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
