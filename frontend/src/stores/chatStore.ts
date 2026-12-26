import { create } from 'zustand'
import { extractRetryAfterSeconds, normalizeApiError } from '../api/client'
import { DEFAULT_MATCH_ID, fetchChatHistory, postChatMessage } from '../api/match'
import {
  isApiChatHistoryResponse,
  isApiChatMessage,
  mapChatErrorMessage,
  mergeChatMessages,
  validateChatDraft,
} from '../features/chat/mappers'
import type { ApiChatMessage, ApiChatWsEvent, ChatErrorKind } from '../types/chat'
import { useAuthStore } from './authStore'

const DEFAULT_RATE_LIMIT_FALLBACK_SEC = 10

interface ChatStore {
  matchId: string
  messages: ApiChatMessage[]
  loading: boolean
  sending: boolean
  unavailable: boolean
  errorKind: ChatErrorKind
  errorMessage: string | null
  retryUntilMs: number | null
  unreadIncomingCount: number
  loadHistory: (matchId?: string) => Promise<void>
  handleWsEvent: (event: ApiChatWsEvent, matchId?: string) => boolean
  sendMessage: (matchId: string, rawText: string) => Promise<{ ok: boolean; preserveDraft: boolean }>
  clearUnread: () => void
  clearError: () => void
  resetAuthScopedState: () => void
}

let historyRequestId = 0

export const useChatStore = create<ChatStore>((set, get) => ({
  matchId: DEFAULT_MATCH_ID,
  messages: [],
  loading: false,
  sending: false,
  unavailable: false,
  errorKind: 'none',
  errorMessage: null,
  retryUntilMs: null,
  unreadIncomingCount: 0,

  loadHistory: async (matchId = DEFAULT_MATCH_ID) => {
    const reqId = ++historyRequestId
    const isInitial = get().messages.length === 0
    if (isInitial) {
      set({ loading: true })
    }

    try {
      const response = await fetchChatHistory(matchId, 50)
      if (reqId !== historyRequestId) return
      if (!isApiChatHistoryResponse(response)) {
        throw new Error('Unexpected chat history format.')
      }

      // Merge REST history with any WS messages that already arrived while loading.
      const merged = mergeChatMessages(get().messages, response.messages)
      set({
        matchId,
        messages: merged,
        loading: false,
        unavailable: false,
        errorKind: get().errorKind === 'unavailable' ? 'none' : get().errorKind,
        errorMessage: get().errorKind === 'unavailable' ? null : get().errorMessage,
      })
    } catch (err) {
      if (reqId !== historyRequestId) return
      const normalized = normalizeApiError(err, 'Unable to load chat messages.')
      // Treat 404, 501, or unauthenticated 401 on public history route as not-yet-available.
      const isPending =
        normalized.status === 404 ||
        normalized.status === 501 ||
        normalized.status === 401

      set({
        loading: false,
        unavailable: isPending,
        errorKind: isPending ? 'none' : 'network',
        errorMessage: isPending ? null : 'Unable to load chat messages right now.',
      })
    }
  },

  handleWsEvent: (event, matchId = DEFAULT_MATCH_ID) => {
    if (event.matchId !== matchId) return false
    const current = get().messages
    if (current.some((msg) => msg.id === event.message.id)) {
      return false
    }
    const merged = mergeChatMessages(current, [event.message])
    set((state) => ({
      messages: merged,
      unavailable: false,
      unreadIncomingCount: state.unreadIncomingCount + 1,
    }))
    return true
  },

  sendMessage: async (matchId, rawText) => {
    if (get().sending) {
      return { ok: false, preserveDraft: true }
    }

    const isAuthenticated = useAuthStore.getState().status === 'authenticated'
    if (!isAuthenticated) {
      set({
        errorKind: 'auth',
        errorMessage: 'Please sign in to send chat messages.',
      })
      return { ok: false, preserveDraft: true }
    }

    const retryUntil = get().retryUntilMs
    if (retryUntil !== null && retryUntil > Date.now()) {
      return { ok: false, preserveDraft: true }
    }

    const check = validateChatDraft(rawText)
    if (!check.valid) {
      set({
        errorKind: 'validation',
        errorMessage: check.error,
      })
      return { ok: false, preserveDraft: true }
    }

    set({ sending: true, errorKind: 'none', errorMessage: null })
    try {
      const saved = await postChatMessage(matchId, { text: check.trimmed })
      if (!isApiChatMessage(saved)) {
        throw new Error('Unexpected response from chat.')
      }

      // Deduplicate cleanly against WebSocket echo racing with the REST response.
      const merged = mergeChatMessages(get().messages, [saved])
      set({
        messages: merged,
        sending: false,
        unavailable: false,
        errorKind: 'none',
        errorMessage: null,
      })
      return { ok: true, preserveDraft: false }
    } catch (err) {
      const normalized = normalizeApiError(err, 'Unable to send your message right now.')
      const status = normalized.status

      if (status === 400) {
        set({
          sending: false,
          errorKind: 'validation',
          errorMessage: mapChatErrorMessage(400, normalized.message),
        })
        return { ok: false, preserveDraft: true }
      }
      if (status === 401) {
        set({
          sending: false,
          errorKind: 'auth',
          errorMessage: mapChatErrorMessage(401, null),
        })
        return { ok: false, preserveDraft: true }
      }
      if (status === 422) {
        set({
          sending: false,
          errorKind: 'moderation',
          errorMessage: mapChatErrorMessage(422, normalized.message),
        })
        return { ok: false, preserveDraft: true }
      }
      if (status === 429) {
        const retrySec = extractRetryAfterSeconds(err) ?? DEFAULT_RATE_LIMIT_FALLBACK_SEC
        set({
          sending: false,
          errorKind: 'rate_limit',
          errorMessage: mapChatErrorMessage(429, normalized.message),
          retryUntilMs: Date.now() + retrySec * 1000,
        })
        return { ok: false, preserveDraft: true }
      }
      if (status === 503) {
        set({
          sending: false,
          errorKind: 'unavailable',
          errorMessage: mapChatErrorMessage(503, null),
        })
        return { ok: false, preserveDraft: true }
      }
      if (status === 404 || status === 501) {
        set({
          sending: false,
          unavailable: true,
          errorKind: 'unavailable',
          errorMessage: 'Fan chat is coming soon.',
        })
        return { ok: false, preserveDraft: true }
      }

      set({
        sending: false,
        errorKind: 'network',
        errorMessage: normalized.message,
      })
      return { ok: false, preserveDraft: true }
    }
  },

  clearUnread: () => set({ unreadIncomingCount: 0 }),

  clearError: () => set({ errorKind: 'none', errorMessage: null }),

  // Keep public read-only chat history on logout while resetting user-scoped error/rate state.
  resetAuthScopedState: () =>
    set({
      sending: false,
      errorKind: 'none',
      errorMessage: null,
      retryUntilMs: null,
    }),
}))
