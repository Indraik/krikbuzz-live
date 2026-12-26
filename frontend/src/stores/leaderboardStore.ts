import { create } from 'zustand'
import { normalizeApiError } from '../api/client'
import { DEFAULT_MATCH_ID, fetchLeaderboard } from '../api/match'
import {
  isApiLeaderboardResponse,
  isSessionStale,
  sortLeaderboardEntries,
} from '../features/leaderboard/mappers'
import type { ApiLeaderboardEntry, ApiLeaderboardWsEvent } from '../types/leaderboard'

export interface LeaderboardStateData {
  matchId: string
  sessionId: number | null
  entries: ApiLeaderboardEntry[]
  wsVersion: number
  source: 'none' | 'rest' | 'ws'
  lastUpdatedAt: string | null
}

/**
 * Pure helper to apply a WebSocket leaderboard event while rejecting wrong-match
 * or older-session events.
 */
export function applyLeaderboardWsUpdate(
  current: LeaderboardStateData,
  event: ApiLeaderboardWsEvent,
  expectedMatchId: string,
): { state: LeaderboardStateData; applied: boolean } {
  if (event.matchId !== expectedMatchId) {
    return { state: current, applied: false }
  }
  if (isSessionStale(current.sessionId, event.sessionId)) {
    return { state: current, applied: false }
  }

  return {
    state: {
      matchId: event.matchId,
      sessionId: event.sessionId,
      entries: sortLeaderboardEntries(event.leaderboard),
      wsVersion: current.wsVersion + 1,
      source: 'ws',
      lastUpdatedAt: new Date().toISOString(),
    },
    applied: true,
  }
}

/**
 * Pure helper to apply a REST leaderboard response while rejecting stale REST
 * responses that arrived after a newer WS event or older session.
 */
export function applyLeaderboardRestUpdate(
  current: LeaderboardStateData,
  response: { matchId: string; sessionId: number | null; leaderboard: ApiLeaderboardEntry[] },
  capturedWsVersion: number,
  expectedMatchId: string,
): { state: LeaderboardStateData; applied: boolean } {
  if (response.matchId !== expectedMatchId) {
    return { state: current, applied: false }
  }
  if (isSessionStale(current.sessionId, response.sessionId)) {
    return { state: current, applied: false }
  }
  // If a newer WebSocket leaderboard update arrived while this REST request was in flight,
  // keep the WS update unless the REST response is for a newer session.
  const isNewerSession =
    response.sessionId !== null &&
    (current.sessionId === null || response.sessionId > current.sessionId)
  if (!isNewerSession && current.wsVersion > capturedWsVersion) {
    return { state: current, applied: false }
  }

  return {
    state: {
      matchId: response.matchId,
      sessionId: response.sessionId,
      entries: sortLeaderboardEntries(response.leaderboard),
      wsVersion: current.wsVersion,
      source: 'rest',
      lastUpdatedAt: new Date().toISOString(),
    },
    applied: true,
  }
}

interface LeaderboardStore {
  data: LeaderboardStateData
  loading: boolean
  error: string | null
  unavailable: boolean
  loadLeaderboard: (matchId?: string) => Promise<void>
  handleWsEvent: (event: ApiLeaderboardWsEvent, matchId?: string) => boolean
  resetForSession: (matchId: string, sessionId: number | null) => void
}

let requestSeq = 0

function initialData(matchId: string): LeaderboardStateData {
  return {
    matchId,
    sessionId: null,
    entries: [],
    wsVersion: 0,
    source: 'none',
    lastUpdatedAt: null,
  }
}

export const useLeaderboardStore = create<LeaderboardStore>((set, get) => ({
  data: initialData(DEFAULT_MATCH_ID),
  loading: false,
  error: null,
  unavailable: false,

  loadLeaderboard: async (matchId = DEFAULT_MATCH_ID) => {
    const reqId = ++requestSeq
    const capturedWsVersion = get().data.wsVersion
    const isInitialLoad = get().data.source === 'none'
    if (isInitialLoad) {
      set({ loading: true, error: null })
    }

    try {
      const response = await fetchLeaderboard(matchId)
      if (reqId !== requestSeq) return
      if (!isApiLeaderboardResponse(response)) {
        throw new Error('Unexpected leaderboard response format.')
      }

      const applied = applyLeaderboardRestUpdate(get().data, response, capturedWsVersion, matchId)
      set({
        data: applied.state,
        loading: false,
        error: null,
        unavailable: false,
      })
    } catch (err) {
      if (reqId !== requestSeq) return
      const normalized = normalizeApiError(err, 'Unable to load leaderboard.')
      const isPendingEndpoint = normalized.status === 404 || normalized.status === 501
      set({
        loading: false,
        unavailable: isPendingEndpoint,
        error: isPendingEndpoint ? null : normalized.message,
      })
    }
  },

  handleWsEvent: (event, matchId = DEFAULT_MATCH_ID) => {
    const result = applyLeaderboardWsUpdate(get().data, event, matchId)
    if (result.applied) {
      set({
        data: result.state,
        loading: false,
        error: null,
        unavailable: false,
      })
    }
    return result.applied
  },

  resetForSession: (matchId, sessionId) => {
    const current = get().data
    if (isSessionStale(current.sessionId, sessionId)) return
    if (current.matchId === matchId && current.sessionId === sessionId) return
    set({
      data: {
        ...initialData(matchId),
        sessionId,
      },
      error: null,
    })
  },
}))
