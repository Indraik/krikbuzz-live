import { create } from 'zustand'
import { normalizeApiError } from '../api/client'
import {
  askMatchQuestion,
  DEFAULT_MATCH_ID,
  fetchCommentary,
  fetchInningsSummary,
} from '../api/match'
import {
  isApiAskResponse,
  isApiCommentaryEvent,
  isApiInningsSummary,
  makeCommentaryKey,
  validateAskQuestion,
} from '../features/ask/mappers'
import {
  applyCommentaryEvent,
  createInitialCommentaryState,
  promotePendingCommentary,
  type CommentarySyncState,
} from '../features/match/commentarySync'
import type {
  ApiCommentaryEvent,
  ApiInningsSummary,
  ApiInningsSummaryWsEvent,
  AskMessage,
} from '../types/ask'
import { useAuthStore } from './authStore'

interface AiStore {
  matchId: string
  sessionId: number | null

  // Commentary
  commentary: CommentarySyncState
  commentaryUnavailable: boolean

  // Innings Summaries (scoped to active sessionId)
  summaries: Record<number, ApiInningsSummary>
  summaryLoading: Record<number, boolean>
  summaryUnavailable: Record<number, boolean>

  // Ask the Match conversational Q&A (scoped to active sessionId)
  askMessages: AskMessage[]
  askLoading: boolean
  askUnavailable: boolean
  askError: string | null
  lastFailedQuestion: string | null

  syncSession: (matchId: string, sessionId: number | null) => void
  handleCommentaryWs: (event: ApiCommentaryEvent, knownBallKeys: Set<string>, matchId?: string) => void
  promotePending: (knownBallKeys: Set<string>) => void
  loadCommentary: (matchId: string, knownBallKeys: Set<string>, since?: number) => Promise<void>

  handleSummaryWs: (event: ApiInningsSummaryWsEvent, matchId?: string) => void
  loadSummary: (matchId: string, innings: number, sessionId?: number | null) => Promise<void>

  ask: (matchId: string, rawQuestion: string) => Promise<boolean>
  retryLastQuestion: (matchId: string) => Promise<boolean>
  clearConversation: () => void
  resetAuthScopedAsk: () => void
}

let askMsgSeq = 0

function nextMessageId(role: 'user' | 'assistant'): string {
  askMsgSeq += 1
  return `${role}-${Date.now()}-${askMsgSeq}`
}

export const useAiStore = create<AiStore>((set, get) => ({
  matchId: DEFAULT_MATCH_ID,
  sessionId: null,

  commentary: createInitialCommentaryState(),
  commentaryUnavailable: false,

  summaries: {},
  summaryLoading: {},
  summaryUnavailable: {},

  askMessages: [],
  askLoading: false,
  askUnavailable: false,
  askError: null,
  lastFailedQuestion: null,

  syncSession: (matchId, sessionId) => {
    const current = get()
    if (current.matchId === matchId && current.sessionId === sessionId) return

    const isSessionRollover =
      current.sessionId !== null && sessionId !== null && sessionId !== current.sessionId

    set({
      matchId,
      sessionId,
      ...(isSessionRollover
        ? {
            // Never show old session summaries or stale Q&A answers after rollover.
            summaries: {},
            summaryLoading: {},
            summaryUnavailable: {},
            askMessages: [],
            askError: null,
            lastFailedQuestion: null,
          }
        : {}),
    })
  },

  handleCommentaryWs: (event, knownBallKeys, matchId = DEFAULT_MATCH_ID) => {
    if (event.matchId !== matchId) return
    const result = applyCommentaryEvent(get().commentary, event, knownBallKeys)
    if (result.status !== 'duplicate') {
      set({ commentary: result.state, commentaryUnavailable: false })
    }
  },

  promotePending: (knownBallKeys) => {
    const next = promotePendingCommentary(get().commentary, knownBallKeys)
    if (next !== get().commentary) {
      set({ commentary: next })
    }
  },

  loadCommentary: async (matchId, knownBallKeys, since) => {
    const cursor = since ?? get().commentary.lastBallSeq
    try {
      const items = await fetchCommentary(matchId, Math.max(0, cursor - 6), 50)
      let state = get().commentary
      for (const item of items) {
        if (isApiCommentaryEvent(item)) {
          state = applyCommentaryEvent(state, item, knownBallKeys).state
        }
      }
      set({ commentary: state, commentaryUnavailable: false })
    } catch (err) {
      const normalized = normalizeApiError(err)
      if (normalized.status === 404 || normalized.status === 501 || normalized.status === 401) {
        set({ commentaryUnavailable: true })
      }
    }
  },

  handleSummaryWs: (event, matchId = DEFAULT_MATCH_ID) => {
    if (event.matchId !== matchId) return
    const currentSession = get().sessionId
    // Ignore stale summaries belonging to an older match session.
    if (currentSession !== null && event.sessionId < currentSession) return
    const { type: _ignoredType, ...summary } = event
    void _ignoredType
    set((state) => ({
      sessionId: currentSession === null || event.sessionId >= currentSession ? event.sessionId : currentSession,
      summaries: { ...state.summaries, [summary.innings]: summary },
      summaryLoading: { ...state.summaryLoading, [summary.innings]: false },
      summaryUnavailable: { ...state.summaryUnavailable, [summary.innings]: false },
    }))
  },

  loadSummary: async (matchId, innings, sessionId) => {
    if (innings !== 1 && innings !== 2) return
    const targetSession = sessionId ?? get().sessionId
    set((state) => ({
      summaryLoading: { ...state.summaryLoading, [innings]: true },
    }))

    try {
      const summary = await fetchInningsSummary(matchId, innings, targetSession)
      if (!isApiInningsSummary(summary)) {
        throw new Error('Unexpected summary format.')
      }
      const currentSession = get().sessionId
      if (currentSession !== null && summary.sessionId < currentSession) {
        set((state) => ({ summaryLoading: { ...state.summaryLoading, [innings]: false } }))
        return
      }
      set((state) => ({
        summaries: { ...state.summaries, [innings]: summary },
        summaryLoading: { ...state.summaryLoading, [innings]: false },
        summaryUnavailable: { ...state.summaryUnavailable, [innings]: false },
      }))
    } catch (err) {
      const normalized = normalizeApiError(err)
      const isPending =
        normalized.status === 404 || normalized.status === 501 || normalized.status === 401
      set((state) => ({
        summaryLoading: { ...state.summaryLoading, [innings]: false },
        summaryUnavailable: { ...state.summaryUnavailable, [innings]: isPending },
      }))
    }
  },

  ask: async (matchId, rawQuestion) => {
    if (get().askLoading) return false
    const check = validateAskQuestion(rawQuestion)
    if (!check.valid) {
      set({ askError: check.error })
      return false
    }

    const isAuthenticated = useAuthStore.getState().status === 'authenticated'
    if (!isAuthenticated) {
      set({ askError: 'Please sign in to ask questions about this match.' })
      return false
    }

    const userMsg: AskMessage = {
      id: nextMessageId('user'),
      role: 'user',
      text: check.trimmed,
      status: 'ok',
      createdAt: new Date().toISOString(),
    }

    set((state) => ({
      askMessages: [...state.askMessages, userMsg].slice(-40),
      askLoading: true,
      askError: null,
      lastFailedQuestion: null,
    }))

    try {
      const response = await askMatchQuestion(matchId, check.trimmed)
      if (!isApiAskResponse(response)) {
        throw new Error('Unable to read answer.')
      }

      const aiMsg: AskMessage = {
        id: nextMessageId('assistant'),
        role: 'assistant',
        text: response.answer.trim(),
        status: 'ok',
        createdAt: new Date().toISOString(),
      }
      set((state) => ({
        askMessages: [...state.askMessages, aiMsg].slice(-40),
        askLoading: false,
        askUnavailable: false,
        askError: null,
      }))
      return true
    } catch (err) {
      const normalized = normalizeApiError(err, 'Unable to answer right now. Please try again.')
      if (normalized.status === 404 || normalized.status === 501) {
        set({
          askLoading: false,
          askUnavailable: true,
          askError: 'Ask the Match is coming soon.',
          lastFailedQuestion: check.trimmed,
        })
        return false
      }
      const friendly =
        normalized.status === 401
          ? 'Please sign in to ask questions about this match.'
          : normalized.status === 429
            ? 'You are asking too quickly. Please wait a moment and try again.'
            : normalized.status === 503
              ? 'Match Q&A is temporarily unavailable. Please try again shortly.'
              : normalized.message

      set({
        askLoading: false,
        askError: friendly,
        lastFailedQuestion: check.trimmed,
      })
      return false
    }
  },

  retryLastQuestion: async (matchId) => {
    const q = get().lastFailedQuestion
    if (!q) return false
    return get().ask(matchId, q)
  },

  clearConversation: () =>
    set({
      askMessages: [],
      askError: null,
      lastFailedQuestion: null,
    }),

  resetAuthScopedAsk: () =>
    set({
      askLoading: false,
      askError: null,
      lastFailedQuestion: null,
    }),
}))

export { makeCommentaryKey }
