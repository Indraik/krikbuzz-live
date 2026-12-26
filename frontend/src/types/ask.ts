export interface AskAnswer {
  question: string
  answer: string
  evidence: string[]
  source: 'GENERATED' | 'CACHED_AI' | 'FALLBACK'
  asOfSeq: number | null
  answeredAt: string
}
