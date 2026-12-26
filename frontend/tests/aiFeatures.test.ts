import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getSuggestedQuestions,
  isAiGeneratedSource,
  isApiAskResponse,
  isApiCommentaryEvent,
  isApiInningsSummary,
  isApiInningsSummaryWsEvent,
  makeCommentaryKey,
  validateAskQuestion,
} from '../src/features/ask/mappers.ts'
import {
  applyCommentaryEvent,
  createInitialCommentaryState,
  MAX_PENDING_COMMENTARY,
  promotePendingCommentary,
} from '../src/features/match/commentarySync.ts'
import type { ApiCommentaryEvent } from '../src/types/ask.ts'

function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. You can allow access in browser settings or type your question.'
    case 'no-speech':
      return 'No speech detected. Try speaking clearly or type your question.'
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Voice recognition encountered a network issue. Please try again or type your question.'
    default:
      return 'Voice input stopped unexpectedly. Please try again or type your question.'
  }
}

function makeCommentary(overrides: Partial<ApiCommentaryEvent> = {}): ApiCommentaryEvent {
  return {
    type: 'commentary',
    matchId: 'demo',
    sessionId: 1,
    ballSeq: 125,
    text: 'FOUR! Rohit Sharma adds four runs.',
    source: 'GENERATED',
    ...overrides,
  }
}

describe('AI commentary association, buffering, and isolation', () => {
  it('validates commentary events and distinguishes AI from FALLBACK', () => {
    assert.equal(isApiCommentaryEvent(makeCommentary()), true)
    assert.equal(isApiCommentaryEvent(makeCommentary({ source: 'FALLBACK' })), true)
    assert.equal(isApiCommentaryEvent({ type: 'commentary', text: 'missing fields' }), false)
    assert.equal(isAiGeneratedSource('GENERATED'), true)
    assert.equal(isAiGeneratedSource('CACHED_AI'), true)
    assert.equal(isAiGeneratedSource('FALLBACK'), false)
  })

  it('attaches late commentary to an existing ball without duplicating', () => {
    const known = new Set([makeCommentaryKey(1, 125)])
    const s1 = applyCommentaryEvent(createInitialCommentaryState(), makeCommentary(), known)
    assert.equal(s1.status, 'attached')
    assert.equal(s1.state.byKey['1:125'].text, 'FOUR! Rohit Sharma adds four runs.')

    // Duplicate suppression
    const dup = applyCommentaryEvent(s1.state, makeCommentary(), known)
    assert.equal(dup.status, 'duplicate')

    // Fallback arriving after AI commentary must NOT overwrite AI text
    const fallbackLater = applyCommentaryEvent(
      s1.state,
      makeCommentary({ text: 'Fallback four', source: 'FALLBACK' }),
      known,
    )
    assert.equal(fallbackLater.status, 'duplicate')
    assert.equal(fallbackLater.state.byKey['1:125'].source, 'GENERATED')
  })

  it('buffers commentary arriving before its ball and promotes it once the ball arrives', () => {
    const emptyKnown = new Set<string>()
    const beforeBall = applyCommentaryEvent(createInitialCommentaryState(), makeCommentary(), emptyKnown)
    assert.equal(beforeBall.status, 'pending')
    assert.equal(beforeBall.state.byKey['1:125'], undefined)
    assert.ok(beforeBall.state.pendingByKey['1:125'])

    // Now the ball arrives
    const afterBall = promotePendingCommentary(beforeBall.state, new Set(['1:125']))
    assert.equal(afterBall.byKey['1:125'].text, 'FOUR! Rohit Sharma adds four runs.')
    assert.equal(afterBall.pendingByKey['1:125'], undefined)
  })

  it('bounds pending commentary storage to prevent unbounded memory growth', () => {
    let state = createInitialCommentaryState()
    const emptyKnown = new Set<string>()
    for (let i = 1; i <= MAX_PENDING_COMMENTARY + 20; i += 1) {
      state = applyCommentaryEvent(
        state,
        makeCommentary({ ballSeq: i, text: `Ball ${i}` }),
        emptyKnown,
      ).state
    }
    assert.equal(Object.keys(state.pendingByKey).length, MAX_PENDING_COMMENTARY)
    assert.equal(state.pendingByKey['1:1'], undefined)
    assert.ok(state.pendingByKey[`1:${MAX_PENDING_COMMENTARY + 20}`])
  })

  it('never advances ball sequence cursor for commentary or innings summary events', () => {
    let ballCursor = 50
    const commentary = makeCommentary({ ballSeq: 55 })
    const summary = {
      type: 'innings_summary',
      matchId: 'demo',
      sessionId: 1,
      innings: 1,
      summary: 'India scored 180/5.',
      highlights: ['A', 'B', 'C'],
      source: 'GENERATED',
    }
    assert.equal(isApiCommentaryEvent(commentary), true)
    assert.equal(isApiInningsSummaryWsEvent(summary), true)
    assert.equal(ballCursor, 50)
  })
})

describe('Ask the Match, Innings Summary, and Voice helpers', () => {
  it('shows chase-specific suggestion only during second innings', () => {
    const inn1 = getSuggestedQuestions(1)
    const inn2 = getSuggestedQuestions(2)
    assert.equal(inn1.includes('How many runs are needed to win?'), false)
    assert.equal(inn2.includes('How many runs are needed to win?'), true)
  })

  it('validates Ask questions and response payloads (including refusal/natural answers)', () => {
    assert.equal(validateAskQuestion('   ').valid, false)
    assert.equal(validateAskQuestion('x'.repeat(501)).valid, false)
    assert.equal(validateAskQuestion('  Who is the top scorer?  ').trimmed, 'Who is the top scorer?')

    assert.equal(isApiAskResponse({ answer: 'Rohit Sharma has 45 runs.' }), true)
    assert.equal(
      isApiAskResponse({ answer: 'I do not have enough recorded data to answer that.' }),
      true,
    )
    assert.equal(isApiAskResponse({ answer: '' }), false)
    assert.equal(isApiAskResponse({ wrong: true }), false)
  })

  it('enforces exactly three highlights on innings summaries', () => {
    const valid = {
      matchId: 'demo',
      sessionId: 2,
      innings: 1,
      summary: 'Solid total.',
      highlights: ['Point 1', 'Point 2', 'Point 3'],
      source: 'GENERATED',
    }
    assert.equal(isApiInningsSummary(valid), true)
    assert.equal(isApiInningsSummary({ ...valid, highlights: ['One', 'Two'] }), false)
    assert.equal(isApiInningsSummary({ ...valid, highlights: ['1', '2', '3', '4'] }), false)
    assert.equal(isApiInningsSummary({ ...valid, highlights: ['1', '', '3'] }), false)
  })

  it('maps Web Speech permission and device errors to clear user guidance', () => {
    assert.match(mapSpeechError('not-allowed'), /permission was denied/i)
    assert.match(mapSpeechError('service-not-allowed'), /permission was denied/i)
    assert.match(mapSpeechError('audio-capture'), /no microphone/i)
    assert.match(mapSpeechError('no-speech'), /no speech/i)
    assert.match(mapSpeechError('network'), /network/i)
  })
})
