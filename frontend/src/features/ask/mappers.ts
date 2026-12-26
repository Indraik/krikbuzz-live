import type {
  AiContentSource,
  ApiAskResponse,
  ApiCommentaryEvent,
  ApiInningsSummary,
  ApiInningsSummaryWsEvent,
} from '../../types/ask.ts'

const AI_SOURCES: readonly AiContentSource[] = ['GENERATED', 'CACHED_AI', 'FALLBACK']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value)
}

export function isAiContentSource(value: unknown): value is AiContentSource {
  return typeof value === 'string' && AI_SOURCES.includes(value as AiContentSource)
}

export function isApiCommentaryEvent(value: unknown): value is ApiCommentaryEvent {
  if (!isRecord(value)) return false
  if (value.type !== 'commentary') return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!isFiniteInt(value.sessionId) || value.sessionId < 1) return false
  if (!isFiniteInt(value.ballSeq) || value.ballSeq < 1) return false
  if (typeof value.text !== 'string' || value.text.trim().length === 0) return false
  if (!isAiContentSource(value.source)) return false
  return true
}

export function isApiAskResponse(value: unknown): value is ApiAskResponse {
  if (!isRecord(value)) return false
  return typeof value.answer === 'string' && value.answer.trim().length > 0
}

export function isApiInningsSummary(value: unknown): value is ApiInningsSummary {
  if (!isRecord(value)) return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!isFiniteInt(value.sessionId) || value.sessionId < 1) return false
  if (!isFiniteInt(value.innings) || (value.innings !== 1 && value.innings !== 2)) return false
  if (typeof value.summary !== 'string' || value.summary.trim().length === 0) return false
  if (!Array.isArray(value.highlights) || value.highlights.length !== 3) return false
  if (!value.highlights.every((item) => typeof item === 'string' && item.trim().length > 0)) {
    return false
  }
  if (!isAiContentSource(value.source)) return false
  return true
}

export function isApiInningsSummaryWsEvent(value: unknown): value is ApiInningsSummaryWsEvent {
  if (!isRecord(value) || value.type !== 'innings_summary') return false
  return isApiInningsSummary(value)
}

export function makeCommentaryKey(sessionId: number, ballSeq: number): string {
  return `${sessionId}:${ballSeq}`
}

/** True only for actual AI-generated or cached AI text; never labels FALLBACK as AI. */
export function isAiGeneratedSource(source: AiContentSource): boolean {
  return source === 'GENERATED' || source === 'CACHED_AI'
}

export function getSuggestedQuestions(innings: number): string[] {
  const base = [
    'Who is the top scorer?',
    'How many sixes were hit?',
    'What happened in the last over?',
    'What is the current run rate?',
    'Who has taken the most wickets?',
  ]
  if (innings === 2) {
    base.push('How many runs are needed to win?')
  }
  return base
}

export function validateAskQuestion(raw: string): { valid: boolean; trimmed: string; error: string | null } {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { valid: false, trimmed, error: 'Enter a question about the match.' }
  }
  if (trimmed.length > 300) {
    return { valid: false, trimmed, error: 'Questions must be 300 characters or fewer.' }
  }
  return { valid: true, trimmed, error: null }
}
