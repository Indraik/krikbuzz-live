export type AiContentSource = 'GENERATED' | 'CACHED_AI' | 'FALLBACK'

export interface ApiCommentaryEvent {
  type: 'commentary'
  matchId: string
  sessionId: number
  ballSeq: number
  text: string
  source: AiContentSource
}

export interface ApiCommentaryResponse {
  matchId?: string
  commentary: Omit<ApiCommentaryEvent, 'type'>[]
}

export interface AskMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  status?: 'ok' | 'error'
  createdAt: string
}

export interface ApiAskRequest {
  question: string
}

export interface ApiAskResponse {
  answer: string
}

export interface ApiInningsSummary {
  matchId: string
  sessionId: number
  innings: number
  summary: string
  highlights: [string, string, string] | string[]
  source: AiContentSource
}

export interface ApiInningsSummaryWsEvent extends ApiInningsSummary {
  type: 'innings_summary'
}
