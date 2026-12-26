import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  computeRateLimitRemaining,
  isApiChatHistoryResponse,
  isApiChatMessage,
  isApiChatWsEvent,
  mapChatErrorMessage,
  mergeChatMessages,
  validateChatDraft,
} from '../src/features/chat/mappers.ts'
import type { ApiChatMessage } from '../src/types/chat.ts'

function makeMsg(id: number, overrides: Partial<ApiChatMessage> = {}): ApiChatMessage {
  return {
    id,
    matchId: 'demo',
    userId: 7,
    name: 'Indra',
    text: `Message ${id}`,
    createdAt: `2026-12-26T14:30:${String(id % 60).padStart(2, '0')}Z`,
    ...overrides,
  }
}

describe('Fan chat mapping, validation, and ordering', () => {
  it('validates REST history, message, and WebSocket event shapes', () => {
    const msg = makeMsg(101)
    assert.equal(isApiChatMessage(msg), true)
    assert.equal(isApiChatHistoryResponse({ matchId: 'demo', messages: [msg] }), true)
    assert.equal(isApiChatWsEvent({ type: 'chat', matchId: 'demo', message: msg }), true)

    assert.equal(isApiChatMessage({ id: 1, text: 'missing user' }), false)
    assert.equal(isApiChatWsEvent({ type: 'ball', matchId: 'demo', message: msg }), false)
  })

  it('validates draft length and rejects blank submissions', () => {
    assert.equal(validateChatDraft('   ').valid, false)
    assert.equal(validateChatDraft('a'.repeat(501)).valid, false)
    const ok = validateChatDraft('  What a six!  ')
    assert.equal(ok.valid, true)
    assert.equal(ok.trimmed, 'What a six!')
  })

  it('deduplicates messages and handles REST vs WebSocket echo race', () => {
    const msg = makeMsg(101, { text: 'Fantastic six!' })
    // WS echo arrives first, REST response arrives second with identical ID
    const afterWs = mergeChatMessages([], [msg])
    const afterRest = mergeChatMessages(afterWs, [msg])
    assert.equal(afterRest.length, 1)
    assert.equal(afterRest[0].id, 101)
    assert.equal(afterRest[0].text, 'Fantastic six!')
  })

  it('sorts chronologically by createdAt and id and bounds memory', () => {
    const merged = mergeChatMessages(
      [makeMsg(3, { createdAt: '2026-12-26T14:30:10Z' })],
      [
        makeMsg(1, { createdAt: '2026-12-26T14:30:05Z' }),
        makeMsg(2, { createdAt: '2026-12-26T14:30:05Z' }),
      ],
    )
    assert.deepEqual(
      merged.map((m) => m.id),
      [1, 2, 3],
    )

    const many = Array.from({ length: 180 }, (_, idx) =>
      makeMsg(idx + 1, { createdAt: new Date(1700000000000 + idx * 1000).toISOString() }),
    )
    const bounded = mergeChatMessages([], many, 150)
    assert.equal(bounded.length, 150)
    assert.equal(bounded[0].id, 31)
    assert.equal(bounded[149].id, 180)
  })

  it('merges missed REST history after reconnect without losing live WS messages', () => {
    const existing = [makeMsg(101), makeMsg(104)]
    const restMissed = [makeMsg(100), makeMsg(102), makeMsg(103), makeMsg(104)]
    const merged = mergeChatMessages(existing, restMissed)
    assert.deepEqual(
      merged.map((m) => m.id),
      [100, 101, 102, 103, 104],
    )
  })
})

describe('Fan chat error handling, countdown, and WS isolation', () => {
  it('maps 400, 401, 422, 429, and 503 cleanly without exposing API paths', () => {
    const m400 = mapChatErrorMessage(400, null)
    const m401 = mapChatErrorMessage(401, null)
    const m422 = mapChatErrorMessage(422, null)
    const m429 = mapChatErrorMessage(429, null)
    const m503 = mapChatErrorMessage(503, null)

    for (const msg of [m400, m401, m422, m429, m503]) {
      assert.equal(msg.includes('/api/'), false)
      assert.equal(msg.length > 5, true)
    }
    assert.match(m401, /sign in/i)
    assert.match(m422, /guidelines/i)
    assert.match(m503, /temporarily unavailable/i)
  })

  it('computes rate-limit countdown seconds accurately', () => {
    const now = 1_000_000
    assert.equal(computeRateLimitRemaining(null, now), 0)
    assert.equal(computeRateLimitRemaining(now - 500, now), 0)
    assert.equal(computeRateLimitRemaining(now + 4200, now), 5)
  })

  it('isolates chat WebSocket frames from ball sequence cursor', () => {
    let ballCursor = 99
    let chatReceived = 0
    const raw = JSON.stringify({
      type: 'chat',
      matchId: 'demo',
      message: makeMsg(202),
    })
    const parsed = JSON.parse(raw) as unknown
    if (isApiChatWsEvent(parsed)) {
      chatReceived += 1
    } else {
      ballCursor += 1
    }
    assert.equal(chatReceived, 1)
    assert.equal(ballCursor, 99)
  })
})
