import type {
  ApiBallEvent,
  ApiMatchSummary,
  ApiScorecardResponse,
  DeliveryFlashKind,
} from '../../types/match'

const MAX_FEED_BALLS = 60
const MAX_LAST_SIX = 6
const MAX_BUFFER_SIZE = 256

export interface LiveMatchSyncState {
  matchId: string
  match: ApiMatchSummary | null
  scorecard: ApiScorecardResponse | null
  lastSeq: number
  recentBalls: ApiBallEvent[]
  feedBalls: ApiBallEvent[]
  bufferedBalls: Record<number, ApiBallEvent>
  lastUpdatedAt: string | null
  hasSnapshot: boolean
  sessionChanged: boolean
  inningsChanged: boolean
}

export interface SnapshotResult {
  state: LiveMatchSyncState
  applied: boolean
  reason: 'applied' | 'stale' | 'wrong_match'
}

export interface BallApplyResult {
  state: LiveMatchSyncState
  appliedCount: number
  outcome: 'applied' | 'duplicate' | 'gap' | 'wrong_match'
  needsReplay: boolean
  missingSince: number | null
  needsScorecardRefresh: boolean
  lastAppliedBall: ApiBallEvent | null
  flash: DeliveryFlashKind
}

export function createInitialSyncState(matchId: string): LiveMatchSyncState {
  return {
    matchId,
    match: null,
    scorecard: null,
    lastSeq: 0,
    recentBalls: [],
    feedBalls: [],
    bufferedBalls: {},
    lastUpdatedAt: null,
    hasSnapshot: false,
    sessionChanged: false,
    inningsChanged: false,
  }
}

export function getFlashKind(ball: ApiBallEvent): DeliveryFlashKind {
  if (ball.wicket) return 'wicket'
  if (ball.runs === 6) return 'six'
  if (ball.runs === 4) return 'four'
  if (ball.runs > 0 || ball.extras > 0) return 'score'
  return null
}

function dedupeAndSortDesc(balls: ApiBallEvent[]): ApiBallEvent[] {
  const bySeq = new Map<number, ApiBallEvent>()
  for (const ball of balls) {
    bySeq.set(ball.seq, ball)
  }
  return Array.from(bySeq.values())
    .sort((a, b) => b.seq - a.seq)
    .slice(0, MAX_FEED_BALLS)
}

function applySingleContiguousBall(
  state: LiveMatchSyncState,
  ball: ApiBallEvent,
): { state: LiveMatchSyncState; sessionChanged: boolean; inningsChanged: boolean } {
  const prevSummary = state.match
  const sessionChanged =
    prevSummary !== null && prevSummary.sessionId !== null && prevSummary.sessionId !== ball.sessionId
  const inningsChanged =
    prevSummary !== null &&
    (sessionChanged || (prevSummary.innings > 0 && prevSummary.innings !== ball.innings))

  // Keep feed scoped to active session so session transitions start clean.
  const baseFeed = sessionChanged ? [] : state.feedBalls
  const baseRecent = sessionChanged || inningsChanged ? [] : state.recentBalls

  const nextFeed = dedupeAndSortDesc([ball, ...baseFeed])
  const nextRecent = [...baseRecent.filter((b) => b.seq !== ball.seq), ball]
    .sort((a, b) => a.seq - b.seq)
    .slice(-MAX_LAST_SIX)

  // Always use cumulative totalRuns and totalWickets for team scoreboard, never batter `runs`.
  const nextMatch: ApiMatchSummary | null = prevSummary
    ? {
        ...prevSummary,
        sessionId: ball.sessionId,
        status: 'RUNNING',
        innings: ball.innings,
        runs: ball.totalRuns,
        wickets: ball.totalWickets,
        legalBalls: ball.legalBalls,
        overs: ball.overs,
        currentRunRate: ball.currentRunRate,
        target: sessionChanged ? null : prevSummary.target,
        requiredRunRate: sessionChanged ? null : prevSummary.requiredRunRate,
        lastSeq: ball.seq,
      }
    : null

  const nextScorecard: ApiScorecardResponse | null =
    state.scorecard && nextMatch
      ? {
          ...state.scorecard,
          match: nextMatch,
          lastSeq: ball.seq,
          lastSix: nextRecent,
          freeHit: ball.extraType === 'NO_BALL',
          winner: sessionChanged ? null : state.scorecard.winner,
          result: sessionChanged ? null : state.scorecard.result,
        }
      : state.scorecard

  return {
    state: {
      ...state,
      match: nextMatch,
      scorecard: nextScorecard,
      lastSeq: ball.seq,
      recentBalls: nextRecent,
      feedBalls: nextFeed,
      lastUpdatedAt: ball.timestamp,
      sessionChanged,
      inningsChanged,
    },
    sessionChanged,
    inningsChanged,
  }
}

function drainBuffer(
  initialState: LiveMatchSyncState,
  initialApplied: number,
  initialSessionChanged: boolean,
  initialInningsChanged: boolean,
  initialLastBall: ApiBallEvent | null,
  initialNeedsRefresh: boolean,
): BallApplyResult {
  let state = initialState
  let buffer = { ...state.bufferedBalls }
  let appliedCount = initialApplied
  let anySessionChanged = initialSessionChanged
  let anyInningsChanged = initialInningsChanged
  let lastAppliedBall = initialLastBall
  let needsScorecardRefresh = initialNeedsRefresh

  while (true) {
    const nextSeq = state.lastSeq + 1
    const buffered = buffer[nextSeq]
    if (!buffered) break
    delete buffer[nextSeq]
    const step = applySingleContiguousBall({ ...state, bufferedBalls: buffer }, buffered)
    state = step.state
    appliedCount += 1
    lastAppliedBall = buffered
    if (step.sessionChanged) anySessionChanged = true
    if (step.inningsChanged) anyInningsChanged = true
    if (buffered.wicket || step.sessionChanged || step.inningsChanged) {
      needsScorecardRefresh = true
    }
  }

  // Prune any buffered entries that are now stale (<= lastSeq)
  const remainingBuffer: Record<number, ApiBallEvent> = {}
  let hasRemainingGap = false
  for (const key of Object.keys(buffer)) {
    const seq = Number(key)
    if (seq > state.lastSeq) {
      remainingBuffer[seq] = buffer[seq]
      hasRemainingGap = true
    }
  }

  const finalState: LiveMatchSyncState = {
    ...state,
    bufferedBalls: remainingBuffer,
    sessionChanged: anySessionChanged,
    inningsChanged: anyInningsChanged,
  }

  return {
    state: finalState,
    appliedCount,
    outcome: appliedCount > 0 ? 'applied' : hasRemainingGap ? 'gap' : 'duplicate',
    needsReplay: hasRemainingGap,
    missingSince: hasRemainingGap ? finalState.lastSeq : null,
    needsScorecardRefresh,
    lastAppliedBall,
    flash: lastAppliedBall ? getFlashKind(lastAppliedBall) : null,
  }
}

export function applyScorecardSnapshot(
  state: LiveMatchSyncState,
  snapshot: ApiScorecardResponse,
  receivedAt = new Date().toISOString(),
): SnapshotResult {
  if (snapshot.match.id !== state.matchId) {
    return { state, applied: false, reason: 'wrong_match' }
  }

  // Reject stale HTTP snapshots that are behind our already-applied WebSocket state.
  if (state.hasSnapshot && snapshot.lastSeq < state.lastSeq) {
    return { state, applied: false, reason: 'stale' }
  }

  const isNewSession =
    state.match !== null &&
    state.match.sessionId !== null &&
    snapshot.match.sessionId !== state.match.sessionId

  const snapshotLastSix = [...snapshot.lastSix].sort((a, b) => a.seq - b.seq).slice(-MAX_LAST_SIX)

  const mergedFeed = isNewSession
    ? dedupeAndSortDesc(snapshotLastSix)
    : dedupeAndSortDesc([...state.feedBalls, ...snapshotLastSix])

  const baseState: LiveMatchSyncState = {
    ...state,
    match: snapshot.match,
    scorecard: snapshot,
    lastSeq: snapshot.lastSeq,
    recentBalls: snapshotLastSix,
    feedBalls: mergedFeed,
    lastUpdatedAt:
      snapshotLastSix.length > 0
        ? snapshotLastSix[snapshotLastSix.length - 1].timestamp
        : receivedAt,
    hasSnapshot: true,
    sessionChanged: isNewSession,
    inningsChanged: false,
  }

  // If any buffered WS deliveries became contiguous with this fresh snapshot cursor, drain them immediately.
  const drained = drainBuffer(baseState, 0, isNewSession, false, null, false)

  return {
    state: drained.state,
    applied: true,
    reason: 'applied',
  }
}

export function applyBallEvent(
  state: LiveMatchSyncState,
  ball: ApiBallEvent,
): BallApplyResult {
  if (ball.matchId !== state.matchId) {
    return {
      state,
      appliedCount: 0,
      outcome: 'wrong_match',
      needsReplay: false,
      missingSince: null,
      needsScorecardRefresh: false,
      lastAppliedBall: null,
      flash: null,
    }
  }

  // Duplicate or out-of-date delivery: ignore safely without mutating cursor.
  if (ball.seq <= state.lastSeq) {
    return {
      state,
      appliedCount: 0,
      outcome: 'duplicate',
      needsReplay: false,
      missingSince: null,
      needsScorecardRefresh: false,
      lastAppliedBall: null,
      flash: null,
    }
  }

  // Gap detected: buffer the later event and request REST replay without advancing cursor.
  if (ball.seq > state.lastSeq + 1) {
    const nextBuffer: Record<number, ApiBallEvent> = { ...state.bufferedBalls }
    const existingKeys = Object.keys(nextBuffer)
    if (existingKeys.length >= MAX_BUFFER_SIZE) {
      // Drop the furthest future event so earliest gap-adjacent events stay buffered.
      const maxKey = Math.max(...existingKeys.map(Number))
      if (ball.seq < maxKey) {
        delete nextBuffer[maxKey]
        nextBuffer[ball.seq] = ball
      }
    } else {
      nextBuffer[ball.seq] = ball
    }

    return {
      state: { ...state, bufferedBalls: nextBuffer },
      appliedCount: 0,
      outcome: 'gap',
      needsReplay: true,
      missingSince: state.lastSeq,
      needsScorecardRefresh: false,
      lastAppliedBall: null,
      flash: null,
    }
  }

  // Contiguous next delivery (seq === state.lastSeq + 1).
  const step = applySingleContiguousBall(state, ball)
  const needsRefresh = ball.wicket || step.sessionChanged || step.inningsChanged

  return drainBuffer(
    step.state,
    1,
    step.sessionChanged,
    step.inningsChanged,
    ball,
    needsRefresh,
  )
}

export function applyReplayBatch(
  state: LiveMatchSyncState,
  balls: ApiBallEvent[],
): BallApplyResult {
  // Merge valid match-scoped balls into buffer and drain in strict ascending contiguous order.
  const mergedBuffer: Record<number, ApiBallEvent> = { ...state.bufferedBalls }
  let acceptedAny = false

  const sorted = [...balls]
    .filter((b) => b.matchId === state.matchId && b.seq > state.lastSeq)
    .sort((a, b) => a.seq - b.seq)

  for (const ball of sorted) {
    if (!mergedBuffer[ball.seq]) {
      mergedBuffer[ball.seq] = ball
      acceptedAny = true
    }
  }

  const result = drainBuffer(
    { ...state, bufferedBalls: mergedBuffer },
    0,
    false,
    false,
    null,
    false,
  )

  if (!acceptedAny && result.appliedCount === 0 && result.outcome !== 'gap') {
    return { ...result, outcome: 'duplicate' }
  }

  return result
}
