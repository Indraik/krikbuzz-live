export const MAX_CHAT_LENGTH = 500
export const MAX_CHAT_MESSAGES = 150

export interface ApiChatMessage {
  id: number
  matchId?: string
  userId: number
  name: string
  text: string
  createdAt: string
}

export interface ApiChatHistoryResponse {
  matchId: string
  messages: ApiChatMessage[]
}

export interface ApiChatWsEvent {
  type: 'chat'
  matchId: string
  message: ApiChatMessage
}

export interface SubmitChatRequest {
  text: string
}

export type ChatErrorKind =
  | 'none'
  | 'validation'
  | 'auth'
  | 'moderation'
  | 'rate_limit'
  | 'unavailable'
  | 'network'
