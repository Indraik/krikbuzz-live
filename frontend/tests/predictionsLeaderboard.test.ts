import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  findCurrentUserEntry,
  getUserInitials,
  isApiLeaderboardResponse,
  isApiLeaderboardWsEvent,
  isSessionStale,
  sortLeaderboardEntries,
} from '../src/features/leaderboard/mappers.ts'
import {
  buildPredictionRequest,
  derivePredictionOutcome,
  formatPredictionPoints,
  isMyPredictionsResponse,
  isPredictionBucket,
  isPredictionReceipt,
  mapReceiptToHistoryItem,
} from '../src/features/predictions/mappers.ts'
import type { ApiLeaderboardEntry, ApiLeaderboardWsEvent } from '../src/types/leaderboard.ts'
import type { PredictionHistoryItem } from '../src/types/prediction.ts'

// Inline pure equivalents of store helpers to avoid pulling Vite/window modules into Node test runner.
function dispatchMessage(
  raw: string,
  handlers: { onBall: (b: unknown) => void; onLeaderboard: (l: ApiLeaderboardWsEvent) => void },
): 'ball' | 'leaderboard' | 'ignored' {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return 'ignored'
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return 'ignored'
  const msgType = (parsed as { type?: unknown }).type
  if (msgType === 'leaderboard' && isApiLeaderboardWsEvent(parsed)) {
    handlers.onLeaderboard(parsed)
    return 'leaderboard'
  }
  if (msgType === 'ball') {
    const seq = (parsed as { seq?: unknown }).seq
    if (typeof seq === 'number' && Number.isInteger(seq) && seq >= 1) {
      handlers.onBall(parsed)
      return 'ball'
    }
  }
  return 'ignored'
}

interface LbState {
  matchId: string
  sessionId: number | null
  entries: ApiLeaderboardEntry[]
  wsVersion: number
  source: 'none' | 'rest' | 'ws'
}

function applyWsLeaderboard(current: LbState, event: ApiLeaderboardWsEvent, expectedMatchId: string) {
  if (event.matchId !== expectedMatchId) return { state: current, applied: false }
  if (isSessionStale(current.sessionId, event.sessionId)) return { state: current, applied: false }
  return {
    state: {
      matchId: event.matchId,
      sessionId: event.sessionId,
      entries: sortLeaderboardEntries(event.leaderboard),
      wsVersion: current.wsVersion + 1,
      source: 'ws' as const,
    },
    applied: true,
  }
}

function applyRestLeaderboard(
  current: LbState,
  response: { matchId: string; sessionId: number | null; leaderboard: ApiLeaderboardEntry[] },
  capturedWsVersion: number,
  expectedMatchId: string,
) {
  if (response.matchId !== expectedMatchId) return { state: current, applied: false }
  if (isSessionStale(current.sessionId, response.sessionId)) return { state: current, applied: false }
  const isNewerSession =
    response.sessionId !== null && (current.sessionId === null || response.sessionId > current.sessionId)
  if (!isNewerSession && current.wsVersion > capturedWsVersion) {
    return { state: current, applied: false }
  }
  return {
    state: {
      matchId: response.matchId,
      sessionId: response.sessionId,
      entries: sortLeaderboardEntries(response.leaderboard),
      wsVersion: current.wsVersion,
      source: 'rest' as const,
    },
    applied: true,
  }
}

describe('Prediction mapping and UI state helpers', () => {
  it('builds exact POST payload with optional sessionId when available', () => {
    assert.deepEqual(buildPredictionRequest(1, 12, '6-10'), {
      innings: 1,
      over: 12,
      bucket: '6-10',
    })
    assert.deepEqual(buildPredictionRequest(1, 12, '6-10', 10), {
      innings: 1,
      over: 12,
      bucket: '6-10',
      sessionId: 10,
    })
    const receipt = {
      id: 51,
      matchId: 'demo',
      sessionId: 10,
      innings: 1,
      over: 12,
      bucket: '6-10' as const,
      pointsEarned: null,
      status: 'PENDING' as const,
    }
    assert.equal(isPredictionReceipt(receipt), true)
    assert.deepEqual(mapReceiptToHistoryItem(receipt), {
      id: 51,
      innings: 1,
      over: 12,
      bucket: '6-10',
      actualRuns: null,
      actualBucket: null,
      pointsEarned: null,
      status: 'PENDING',
    })
  })

  it('validates allowed bucket values only', () => {
    assert.equal(isPredictionBucket('0-5'), true)
    assert.equal(isPredictionBucket('6-10'), true)
    assert.equal(isPredictionBucket('11+'), true)
    assert.equal(isPredictionBucket('12+'), false)
    assert.equal(isPredictionBucket(''), false)
  })

  it('validates GET /predictions/me response shape', () => {
    const valid = {
      matchId: 'demo',
      sessionId: 1,
      innings: 1,
      eligibleOver: 12,
      canPredict: true,
      currentPrediction: null,
      totalPoints: 20,
      history: [],
    }
    assert.equal(isMyPredictionsResponse(valid), true)
    assert.equal(isMyPredictionsResponse({ ...valid, totalPoints: -5 }), false)
    assert.equal(isMyPredictionsResponse({ ...valid, canPredict: 'yes' }), false)
  })

  it('maps PENDING, CORRECT (+10), ADJACENT (+3), zero-point INCORRECT (+0), and VOID accurately', () => {
    const base: Omit<PredictionHistoryItem, 'id' | 'status' | 'pointsEarned' | 'actualRuns' | 'actualBucket'> = {
      innings: 1,
      over: 12,
      bucket: '6-10',
    }

    const pending: PredictionHistoryItem = { ...base, id: 1, status: 'PENDING', pointsEarned: null, actualRuns: null, actualBucket: null }
    assert.equal(derivePredictionOutcome(pending), 'PENDING')
    assert.equal(formatPredictionPoints(pending), 'Pending')

    const correct: PredictionHistoryItem = { ...base, id: 2, status: 'SCORED', pointsEarned: 10, actualRuns: 8, actualBucket: '6-10' }
    assert.equal(derivePredictionOutcome(correct), 'CORRECT')
    assert.equal(formatPredictionPoints(correct), '+10')

    const adjacent: PredictionHistoryItem = { ...base, id: 3, status: 'SCORED', pointsEarned: 3, actualRuns: 12, actualBucket: '11+' }
    assert.equal(derivePredictionOutcome(adjacent), 'ADJACENT')
    assert.equal(formatPredictionPoints(adjacent), '+3')

    const incorrectZero: PredictionHistoryItem = { ...base, id: 4, status: 'SCORED', pointsEarned: 0, actualRuns: 2, actualBucket: '0-5', bucket: '11+' }
    assert.equal(derivePredictionOutcome(incorrectZero), 'INCORRECT')
    assert.equal(formatPredictionPoints(incorrectZero), '+0')

    const voided: PredictionHistoryItem = { ...base, id: 5, status: 'VOID', pointsEarned: null, actualRuns: null, actualBucket: null }
    assert.equal(derivePredictionOutcome(voided), 'VOID')
    assert.equal(formatPredictionPoints(voided), 'Void')
  })

  it('prevents duplicate submissions while one request is pending', async () => {
    let inFlight = false
    let callCount = 0
    const submitOnce = async () => {
      if (inFlight) return false
      inFlight = true
      callCount += 1
      await Promise.resolve()
      inFlight = false
      return true
    }

    const [first, second] = await Promise.all([submitOnce(), submitOnce()])
    assert.equal(first, true)
    assert.equal(second, false)
    assert.equal(callCount, 1)
  })
})

describe('Leaderboard mapping, session transitions, and WS isolation', () => {
  const sampleEntry: ApiLeaderboardEntry = {
    rank: 1,
    userId: 5,
    name: 'Indra Sharma',
    points: 30,
    correctPredictions: 3,
    totalPredictions: 3,
  }

  it('validates REST leaderboard responses and WS leaderboard events', () => {
    assert.equal(
      isApiLeaderboardResponse({ matchId: 'demo', sessionId: 1, leaderboard: [sampleEntry] }),
      true,
    )
    assert.equal(
      isApiLeaderboardWsEvent({
        type: 'leaderboard',
        matchId: 'demo',
        sessionId: 1,
        leaderboard: [sampleEntry],
      }),
      true,
    )
    assert.equal(
      isApiLeaderboardWsEvent({ type: 'ball', matchId: 'demo', sessionId: 1, leaderboard: [] }),
      false,
    )
    assert.equal(getUserInitials('Indra Sharma'), 'IS')
    assert.equal(getUserInitials('Asha'), 'AS')
    assert.equal(findCurrentUserEntry([sampleEntry], 5)?.name, 'Indra Sharma')
    assert.equal(findCurrentUserEntry([sampleEntry], 99), null)
  })

  it('rejects stale events from older sessions and accepts newer sessions', () => {
    const current: LbState = { matchId: 'demo', sessionId: 2, entries: [sampleEntry], wsVersion: 1, source: 'ws' }
    const staleWs = applyWsLeaderboard(
      current,
      { type: 'leaderboard', matchId: 'demo', sessionId: 1, leaderboard: [] },
      'demo',
    )
    assert.equal(staleWs.applied, false)
    assert.equal(staleWs.state.sessionId, 2)

    const newerWs = applyWsLeaderboard(
      current,
      { type: 'leaderboard', matchId: 'demo', sessionId: 3, leaderboard: [] },
      'demo',
    )
    assert.equal(newerWs.applied, true)
    assert.equal(newerWs.state.sessionId, 3)
  })

  it('prevents stale REST leaderboard responses from overwriting newer WS data', () => {
    const initial: LbState = { matchId: 'demo', sessionId: 1, entries: [], wsVersion: 0, source: 'none' }
    const capturedWsVersion = initial.wsVersion
    const afterWs = applyWsLeaderboard(
      initial,
      { type: 'leaderboard', matchId: 'demo', sessionId: 1, leaderboard: [sampleEntry] },
      'demo',
    ).state

    const staleRest = applyRestLeaderboard(
      afterWs,
      { matchId: 'demo', sessionId: 1, leaderboard: [] },
      capturedWsVersion,
      'demo',
    )
    assert.equal(staleRest.applied, false)
    assert.equal(staleRest.state.entries.length, 1)
    assert.equal(staleRest.state.source, 'ws')
  })

  it('dispatches leaderboard messages without advancing the ball sequence cursor', () => {
    let ballCursor = 42
    let ballCalls = 0
    let leaderboardCalls = 0

    const result = dispatchMessage(
      JSON.stringify({
        type: 'leaderboard',
        matchId: 'demo',
        sessionId: 1,
        leaderboard: [sampleEntry],
      }),
      {
        onBall: () => {
          ballCalls += 1
          ballCursor += 1
        },
        onLeaderboard: () => {
          leaderboardCalls += 1
        },
      },
    )

    assert.equal(result, 'leaderboard')
    assert.equal(leaderboardCalls, 1)
    assert.equal(ballCalls, 0)
    assert.equal(ballCursor, 42)
  })

  it('ignores malformed and unknown non-ball WebSocket frames cleanly', () => {
    let ballCalls = 0
    let lbCalls = 0
    const handlers = {
      onBall: () => {
        ballCalls += 1
      },
      onLeaderboard: () => {
        lbCalls += 1
      },
    }

    assert.equal(dispatchMessage('{not json', handlers), 'ignored')
    assert.equal(dispatchMessage(JSON.stringify({ type: 'ping' }), handlers), 'ignored')
    assert.equal(dispatchMessage(JSON.stringify({ type: 'chat', body: 'hi' }), handlers), 'ignored')
    assert.equal(dispatchMessage(JSON.stringify({ type: 'leaderboard', bad: true }), handlers), 'ignored')
    assert.equal(ballCalls, 0)
    assert.equal(lbCalls, 0)
  })
})
