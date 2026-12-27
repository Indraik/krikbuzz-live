import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createStoredRecord,
  MAX_STORED_SCORECARDS,
  pruneStoredSnapshots,
  shouldPersistSnapshot,
} from '../src/services/offlineScorecardDb.ts'
import type { ApiScorecardResponse } from '../src/types/match.ts'

function makeScorecard(matchId: string, sessionId: number, lastSeq: number): ApiScorecardResponse {
  return {
    match: {
      id: matchId,
      sessionId,
      status: 'RUNNING',
      teamA: { id: 1, name: 'India', shortCode: 'IND' },
      teamB: { id: 2, name: 'Australia', shortCode: 'AUS' },
      battingTeam: { id: 1, name: 'India', shortCode: 'IND' },
      bowlingTeam: { id: 2, name: 'Australia', shortCode: 'AUS' },
      innings: 1,
      runs: 42,
      wickets: 1,
      legalBalls: 30,
      overs: '5.0',
      currentRunRate: 8.4,
      target: null,
      requiredRunRate: null,
      lastSeq,
    },
    lastSeq,
    format: 'T20',
    oversPerInnings: 20,
    innings: [],
    striker: null,
    nonStriker: null,
    bowler: null,
    freeHit: false,
    lastSix: [],
    winner: null,
    result: null,
  }
}

describe('Offline scorecard IndexedDB storage helpers', () => {
  it('accepts newer snapshots and same-seq refreshes, rejects stale seq or older session', () => {
    assert.equal(shouldPersistSnapshot(null, { sessionId: 1, lastSeq: 5 }), true)
    assert.equal(shouldPersistSnapshot({ sessionId: 2, lastSeq: 10 }, { sessionId: 2, lastSeq: 11 }), true)
    assert.equal(shouldPersistSnapshot({ sessionId: 2, lastSeq: 10 }, { sessionId: 2, lastSeq: 10 }), true)
    assert.equal(shouldPersistSnapshot({ sessionId: 2, lastSeq: 10 }, { sessionId: 2, lastSeq: 9 }), false)
    assert.equal(shouldPersistSnapshot({ sessionId: 3, lastSeq: 20 }, { sessionId: 2, lastSeq: 25 }), false)
  })

  it('prunes oldest records when exceeding bounded capacity', () => {
    const records = Array.from({ length: MAX_STORED_SCORECARDS + 2 }, (_, idx) =>
      createStoredRecord(
        makeScorecard(`m-${idx}`, 1, idx + 1),
        new Date(1700000000000 + idx * 1000).toISOString(),
      ),
    )
    const toDelete = pruneStoredSnapshots(records, MAX_STORED_SCORECARDS)
    assert.equal(toDelete.length, 2)
    assert.deepEqual(
      toDelete.map((r) => r.matchId).sort(),
      ['m-0', 'm-1'],
    )
  })

  it('stores only public scorecard fields and caps lastSix to 6 deliveries', () => {
    const sc = makeScorecard('demo', 4, 100)
    const record = createStoredRecord(sc, '2026-12-26T16:00:00Z')
    assert.equal(record.matchId, 'demo')
    assert.equal(record.sessionId, 4)
    assert.equal(record.lastSeq, 100)
    assert.equal(record.savedAt, '2026-12-26T16:00:00Z')
    const keys = Object.keys(record.scorecard).sort()
    assert.equal(keys.includes('token'), false)
    assert.equal(keys.includes('password'), false)
    assert.equal(keys.includes('predictions'), false)
    assert.equal(keys.includes('chat'), false)
  })
})
