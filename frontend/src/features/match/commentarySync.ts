import type { AiContentSource, ApiCommentaryEvent } from '../../types/ask.ts'
import { makeCommentaryKey } from '../ask/mappers.ts'

export const MAX_COMMENTARY_ENTRIES = 120
export const MAX_PENDING_COMMENTARY = 60

export interface BallCommentaryEntry {
  sessionId: number
  ballSeq: number
  text: string
  source: AiContentSource
}

export interface CommentarySyncState {
  byKey: Record<string, BallCommentaryEntry>
  pendingByKey: Record<string, BallCommentaryEntry>
  lastBallSeq: number
}

export function createInitialCommentaryState(): CommentarySyncState {
  return {
    byKey: {},
    pendingByKey: {},
    lastBallSeq: 0,
  }
}

function pruneRecord(
  record: Record<string, BallCommentaryEntry>,
  maxSize: number,
): Record<string, BallCommentaryEntry> {
  const keys = Object.keys(record)
  if (keys.length <= maxSize) return record
  const sorted = keys
    .map((key) => ({ key, entry: record[key] }))
    .sort((a, b) => a.entry.sessionId - b.entry.sessionId || a.entry.ballSeq - b.entry.ballSeq)
  const kept = sorted.slice(sorted.length - maxSize)
  const next: Record<string, BallCommentaryEntry> = {}
  for (const item of kept) {
    next[item.key] = item.entry
  }
  return next
}

/**
 * Purely attaches commentary to a ball keyed by (sessionId, ballSeq).
 * - Never touches the ball sequence cursor.
 * - Suppresses exact duplicate commentary updates.
 * - Buffers commentary arriving before its ball in a bounded pending map.
 * - Prefers AI text over FALLBACK if both arrive for the same delivery.
 */
export function applyCommentaryEvent(
  state: CommentarySyncState,
  event: ApiCommentaryEvent,
  knownBallKeys: Set<string>,
): { state: CommentarySyncState; status: 'attached' | 'pending' | 'duplicate' } {
  const key = makeCommentaryKey(event.sessionId, event.ballSeq)
  const incoming: BallCommentaryEntry = {
    sessionId: event.sessionId,
    ballSeq: event.ballSeq,
    text: event.text,
    source: event.source,
  }

  const existing = state.byKey[key] ?? state.pendingByKey[key]
  if (existing) {
    const sameTextAndSource = existing.text === incoming.text && existing.source === incoming.source
    const existingIsAi = existing.source === 'GENERATED' || existing.source === 'CACHED_AI'
    const incomingIsFallback = incoming.source === 'FALLBACK'
    if (sameTextAndSource || (existingIsAi && incomingIsFallback)) {
      return { state, status: 'duplicate' }
    }
  }

  const lastBallSeq = Math.max(state.lastBallSeq, event.ballSeq)

  if (knownBallKeys.has(key)) {
    const nextPending = { ...state.pendingByKey }
    delete nextPending[key]
    return {
      state: {
        byKey: pruneRecord({ ...state.byKey, [key]: incoming }, MAX_COMMENTARY_ENTRIES),
        pendingByKey: nextPending,
        lastBallSeq,
      },
      status: 'attached',
    }
  }

  return {
    state: {
      ...state,
      pendingByKey: pruneRecord({ ...state.pendingByKey, [key]: incoming }, MAX_PENDING_COMMENTARY),
      lastBallSeq,
    },
    status: 'pending',
  }
}

/**
 * Promotes any buffered pending commentary entries whose balls have now arrived.
 */
export function promotePendingCommentary(
  state: CommentarySyncState,
  knownBallKeys: Set<string>,
): CommentarySyncState {
  const pendingKeys = Object.keys(state.pendingByKey)
  if (pendingKeys.length === 0) return state

  let changed = false
  const nextByKey = { ...state.byKey }
  const nextPending = { ...state.pendingByKey }

  for (const key of pendingKeys) {
    if (knownBallKeys.has(key)) {
      nextByKey[key] = nextPending[key]
      delete nextPending[key]
      changed = true
    }
  }

  if (!changed) return state
  return {
    ...state,
    byKey: pruneRecord(nextByKey, MAX_COMMENTARY_ENTRIES),
    pendingByKey: nextPending,
  }
}
