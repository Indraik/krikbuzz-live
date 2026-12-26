export interface ChatMessageItem {
  id: number
  userId: number
  userName: string
  body: string
  createdAt: string
}

export type ChatErrorKind = 'none' | 'moderation' | 'rate_limit' | 'unavailable' | 'auth' | 'network'
