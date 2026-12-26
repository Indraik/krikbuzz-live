import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyBallEvent,
  applyReplayBatch,
  applyScorecardSnapshot,
  createInitialSyncState,
} from '../src/features/match/liveSync.ts'
import {
  isApiBallEvent,
  isApiScorecardResponse,
  mapBallLabel,
  mapBattingStrikeRate,
  mapStatusBadgeLabel,
} from '../src/features/match/mappers.ts'
import type { ApiBallEvent, ApiScorecardResponse } from '../src/types/match.ts'

const IND = { id: 1, name: 'India', shortCode: 'IND' }
const AUS = { id: 2, name: 'Australia', shortCode: 'AUS' }

function makeBall(overrides: Partial<ApiBallEvent> = {}): ApiBallEvent {
  return {
    type: 'ball',
    matchId: 'demo',
    sessionId: 1,
    seq: 1,
    innings: 1,
    over: 1,
    deliveryNumber: 1,
    striker: { id: 1, name: 'Rohit Sharma' },
    nonStriker: { id: 2, name: 'Yashasvi Jaiswal' },
    bowler: { id: 14, name: 'Mitchell Marsh' },
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    wicket: false,
    wicketType: null,
    legal: true,
    totalRuns: 1,
    totalWickets: 0,
    legalBalls: 1,
    overs: '0.1',
    currentRunRate: 6,
    timestamp: '2026-12-26T10:55:00.123456Z',
    ...overrides,
  }
}

function makeSnapshot(lastSeq = 1, sessionId = 1, overrides: Partial<ApiScorecardResponse> = {}): ApiScorecardResponse {
  const ball = makeBall({ seq: lastSeq, sessionId, totalRuns: 10, totalWickets: 1 })
  return {
    match: {
      id: 'demo',
      sessionId,
      status: 'RUNNING',
      teamA: IND,
      teamB: AUS,
      battingTeam: IND,
      bowlingTeam: AUS,
      innings: 1,
      runs: 10,
      wickets: 1,
      legalBalls: 6,
      overs: '1.0',
      currentRunRate: 10,
      target: null,
      requiredRunRate: null,
      lastSeq,
    },
    lastSeq,
    format: 'T20',
    oversPerInnings: 20,
    innings: [],
    striker: { id: 1, name: 'Rohit Sharma' },
    nonStriker: { id: 2, name: 'Yashasvi Jaiswal' },
    bowler: { id: 14, name: 'Mitchell Marsh' },
    freeHit: false,
    lastSix: lastSeq > 0 ? [ball] : [],
    winner: null,
    result: null,
    ...overrides,
  }
}

describe('API response mapping and validation', () => {
  it('accepts valid ApiBallEvent and ApiScorecardResponse matching backend DTOs', () => {
    const ball = makeBall()
    assert.equal(isApiBallEvent(ball), true)
    assert.equal(isApiScorecardResponse(makeSnapshot(1)), true)
  })

  it('rejects malformed payloads with mismatched old field names', () => {
    assert.equal(isApiBallEvent({ type: 'ball', runsOffBat: 4, extraRuns: 0 }), false)
    assert.equal(isApiBallEvent({ ...makeBall(), type: 'chat' }), false)
    assert.equal(
      isApiScorecardResponse({
        ...makeSnapshot(1),
        match: { ...makeSnapshot(1).match, teamA: { id: 1, name: 'India', shortName: 'IND' } },
      }),
      false,
    )
  })

  it('maps ball labels for wickets, extras, and boundaries', () => {
    assert.equal(mapBallLabel(makeBall({ wicket: true, wicketType: 'BOWLED' })), 'W')
    assert.equal(mapBallLabel(makeBall({ extraType: 'WIDE', extras: 1, runs: 0, legal: false })), 'WD')
    assert.equal(mapBallLabel(makeBall({ extraType: 'WIDE', extras: 2, runs: 0, legal: false })), '2WD')
    assert.equal(mapBallLabel(makeBall({ extraType: 'NO_BALL', extras: 1, runs: 4, legal: false })), '4+NB')
    assert.equal(mapBallLabel(makeBall({ runs: 6 })), '6')
    assert.equal(mapBattingStrikeRate(30, 15), '200.0')
    assert.equal(mapBattingStrikeRate(0, 0), '—')
    assert.equal(mapStatusBadgeLabel('RUNNING'), 'RUNNING')
  })
})

describe('Live ball synchronization reducer', () => {
  it('suppresses duplicate and outdated deliveries without advancing cursor', () => {
    let state = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(5)).state
    const dup = applyBallEvent(state, makeBall({ seq: 5, totalRuns: 999 }))
    assert.equal(dup.outcome, 'duplicate')
    assert.equal(dup.appliedCount, 0)
    assert.equal(dup.state.lastSeq, 5)
    assert.equal(dup.state.match?.runs, 10)

    const old = applyBallEvent(state, makeBall({ seq: 3, totalRuns: 2 }))
    assert.equal(old.outcome, 'duplicate')
    assert.equal(old.state.lastSeq, 5)
  })

  it('rejects deliveries belonging to another matchId', () => {
    const state = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(1)).state
    const wrong = applyBallEvent(state, makeBall({ matchId: 'other', seq: 2 }))
    assert.equal(wrong.outcome, 'wrong_match')
    assert.equal(wrong.state.lastSeq, 1)
  })

  it('uses cumulative totalRuns/totalWickets instead of batter runs', () => {
    const state = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(10)).state
    const next = applyBallEvent(
      state,
      makeBall({ seq: 11, runs: 4, totalRuns: 84, totalWickets: 2, legalBalls: 45, overs: '7.3' }),
    )
    assert.equal(next.outcome, 'applied')
    assert.equal(next.state.match?.runs, 84)
    assert.equal(next.state.match?.wickets, 2)
    assert.equal(next.state.match?.overs, '7.3')
    assert.equal(next.flash, 'four')
    assert.equal(next.state.lastSeq, 11)
  })

  it('detects sequence gap, buffers future event, and replays in order without duplicates', () => {
    const state = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(10)).state
    // Receive seq 13 while cursor is 10 -> gap!
    const gapped = applyBallEvent(state, makeBall({ seq: 13, totalRuns: 50, overs: '2.1' }))
    assert.equal(gapped.outcome, 'gap')
    assert.equal(gapped.needsReplay, true)
    assert.equal(gapped.missingSince, 10)
    assert.equal(gapped.state.lastSeq, 10)
    assert.ok(gapped.state.bufferedBalls[13])

    // Receive out-of-order replay containing missing 11, 12 and duplicate 13.
    const replayed = applyReplayBatch(gapped.state, [
      makeBall({ seq: 12, totalRuns: 46, overs: '2.0' }),
      makeBall({ seq: 11, totalRuns: 44, overs: '1.5' }),
      makeBall({ seq: 13, totalRuns: 50, overs: '2.1' }),
    ])
    assert.equal(replayed.outcome, 'applied')
    assert.equal(replayed.appliedCount, 3)
    assert.equal(replayed.state.lastSeq, 13)
    assert.equal(replayed.state.match?.runs, 50)
    assert.equal(Object.keys(replayed.state.bufferedBalls).length, 0)
    // Verify no duplicate seqs in feedBalls
    const seqs = replayed.state.feedBalls.map((b) => b.seq)
    assert.equal(new Set(seqs).size, seqs.length)
  })

  it('handles innings transitions cleanly while keeping monotonic seq', () => {
    const state = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(120)).state
    const nextInningsBall = makeBall({
      seq: 121,
      sessionId: 1,
      innings: 2,
      over: 1,
      deliveryNumber: 1,
      runs: 2,
      totalRuns: 2,
      totalWickets: 0,
      legalBalls: 1,
      overs: '0.1',
    })
    const res = applyBallEvent(state, nextInningsBall)
    assert.equal(res.outcome, 'applied')
    assert.equal(res.state.inningsChanged, true)
    assert.equal(res.needsScorecardRefresh, true)
    assert.equal(res.state.match?.innings, 2)
    assert.equal(res.state.match?.runs, 2)
    assert.equal(res.state.recentBalls.length, 1)
    assert.equal(res.state.lastSeq, 121)
  })

  it('handles match-session transitions cleanly and clears prior winner/result', () => {
    const completedSnapshot = makeSnapshot(240, 1, {
      winner: IND,
      result: 'India won by 5 runs',
      match: {
        ...makeSnapshot(240, 1).match,
        status: 'COMPLETED',
        target: 180,
      },
    })
    const state = applyScorecardSnapshot(createInitialSyncState('demo'), completedSnapshot).state
    const newSessionBall = makeBall({
      seq: 241,
      sessionId: 2,
      innings: 1,
      over: 1,
      deliveryNumber: 1,
      runs: 6,
      totalRuns: 6,
      totalWickets: 0,
      legalBalls: 1,
      overs: '0.1',
    })
    const res = applyBallEvent(state, newSessionBall)
    assert.equal(res.outcome, 'applied')
    assert.equal(res.state.sessionChanged, true)
    assert.equal(res.needsScorecardRefresh, true)
    assert.equal(res.state.match?.sessionId, 2)
    assert.equal(res.state.match?.status, 'RUNNING')
    assert.equal(res.state.match?.target, null)
    assert.equal(res.state.scorecard?.result, null)
    assert.equal(res.state.scorecard?.winner, null)
    assert.equal(res.state.feedBalls.length, 1)
    assert.equal(res.state.lastSeq, 241)
  })

  it('rejects stale HTTP snapshots behind current WebSocket state', () => {
    const s1 = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(10)).state
    const s2 = applyBallEvent(s1, makeBall({ seq: 11, totalRuns: 45, overs: '1.5' })).state
    const stale = applyScorecardSnapshot(s2, makeSnapshot(10))
    assert.equal(stale.applied, false)
    assert.equal(stale.reason, 'stale')
    assert.equal(stale.state.lastSeq, 11)
    assert.equal(stale.state.match?.runs, 45)
  })

  it('applies same-sequence scorecard catch-up to refresh batter and bowler stats', () => {
    const s1 = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(10)).state
    const s2 = applyBallEvent(s1, makeBall({ seq: 11, totalRuns: 45, overs: '1.5' })).state
    const catchupSnap = makeSnapshot(11, 1, {
      match: { ...makeSnapshot(11).match, runs: 45, overs: '1.5' },
      striker: { id: 2, name: 'Yashasvi Jaiswal' },
      nonStriker: { id: 1, name: 'Rohit Sharma' },
    })
    const res = applyScorecardSnapshot(s2, catchupSnap)
    assert.equal(res.applied, true)
    assert.equal(res.state.lastSeq, 11)
    assert.equal(res.state.scorecard?.striker?.name, 'Yashasvi Jaiswal')
  })

  it('drains buffered contiguous WS events when a newer snapshot arrives', () => {
    const s1 = applyScorecardSnapshot(createInitialSyncState('demo'), makeSnapshot(10)).state
    const gapped = applyBallEvent(s1, makeBall({ seq: 12, totalRuns: 52, overs: '2.0' })).state
    const freshSnap = makeSnapshot(11, 1, {
      match: { ...makeSnapshot(11).match, runs: 48, overs: '1.5' },
    })
    const res = applyScorecardSnapshot(gapped, freshSnap)
    assert.equal(res.applied, true)
    assert.equal(res.state.lastSeq, 12)
    assert.equal(res.state.match?.runs, 52)
    assert.equal(Object.keys(res.state.bufferedBalls).length, 0)
  })
})
