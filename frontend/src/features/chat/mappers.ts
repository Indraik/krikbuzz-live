import {
  MAX_CHAT_LENGTH,
  MAX_CHAT_MESSAGES,
  type ApiChatHistoryResponse,
  type ApiChatMessage,
  type ApiChatWsEvent,
} from '../../types/chat.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value)
}

export function isApiChatMessage(value: unknown): value is ApiChatMessage {
  if (!isRecord(value)) return false
  if (!isFiniteInt(value.id) || value.id < 1) return false
  if (value.matchId !== undefined && (typeof value.matchId !== 'string' || value.matchId.length === 0)) {
    return false
  }
  if (!isFiniteInt(value.userId) || value.userId < 1) return false
  if (typeof value.name !== 'string' || value.name.length === 0) return false
  if (typeof value.text !== 'string') return false
  if (typeof value.createdAt !== 'string' || value.createdAt.length === 0) return false
  return true
}

export function isApiChatHistoryResponse(value: unknown): value is ApiChatHistoryResponse {
  if (!isRecord(value)) return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!Array.isArray(value.messages) || !value.messages.every(isApiChatMessage)) return false
  return true
}

export function isApiChatWsEvent(value: unknown): value is ApiChatWsEvent {
  if (!isRecord(value)) return false
  if (value.type !== 'chat') return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!isApiChatMessage(value.message)) return false
  return true
}

export function validateChatDraft(raw: string): { valid: boolean; trimmed: string; error: string | null } {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { valid: false, trimmed, error: 'Enter a message before sending.' }
  }
  if (raw.includes('\n') || raw.includes('\r')) {
    return {
      valid: false,
      trimmed,
      error: 'Messages must be a single line.',
    }
  }
  if (raw.length > MAX_CHAT_LENGTH || trimmed.length > MAX_CHAT_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Messages must be ${MAX_CHAT_LENGTH} characters or fewer.`,
    }
  }
  return { valid: true, trimmed, error: null }
}

/**
 * Deduplicates by persisted message ID, sorts chronologically (createdAt asc, id asc),
 * and enforces a bounded client memory window keeping the newest messages.
 */
export function mergeChatMessages(
  existing: ApiChatMessage[],
  incoming: ApiChatMessage[],
  maxMessages = MAX_CHAT_MESSAGES,
): ApiChatMessage[] {
  const byId = new Map<number, ApiChatMessage>()
  for (const msg of existing) {
    byId.set(msg.id, msg)
  }
  for (const msg of incoming) {
    byId.set(msg.id, msg)
  }

  const sorted = Array.from(byId.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt)
    const tB = Date.parse(b.createdAt)
    if (!Number.isNaN(tA) && !Number.isNaN(tB) && tA !== tB) {
      return tA - tB
    }
    return a.id - b.id
  })

  if (sorted.length > maxMessages) {
    return sorted.slice(sorted.length - maxMessages)
  }
  return sorted
}

export function mapChatErrorMessage(status: number | null, serverMessage: string | null): string {
  switch (status) {
    case 400:
      return serverMessage ?? 'Please enter a valid message (1 to 500 characters).'
    case 401:
      return 'Please sign in to send chat messages.'
    case 422:
      return serverMessage ?? 'Your message was not posted because it did not meet community guidelines.'
    case 429:
      return serverMessage ?? 'You are sending messages too quickly. Please wait before trying again.'
    case 503:
      return 'Chat moderation is temporarily unavailable. Please try again shortly.'
    default:
      return serverMessage ?? 'Unable to send your message right now. Please try again.'
  }
}

export function computeRateLimitRemaining(retryUntilMs: number | null, nowMs = Date.now()): number {
  if (retryUntilMs === null || retryUntilMs <= nowMs) return 0
  return Math.ceil((retryUntilMs - nowMs) / 1000)
}
