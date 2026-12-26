import type { AskAnswer } from '../types/ask'
import type { ChatMessageItem } from '../types/chat'
import type { LeaderboardEntry } from '../types/leaderboard'
import type { BallEvent, InningsScorecard, MatchSummary } from '../types/match'
import type { OverPrediction, PredictionBucket } from '../types/prediction'
import { apiClient } from './client'

/**
 * Typed contracts matching AGENTS.md for upcoming backend endpoints.
 * The UI does not call unimplemented routes automatically to avoid noisy 401/404s
 * and never fabricates responses in production.
 */
export const MATCH_API_ENDPOINTS = {
  matches: '/matches',
  balls: (matchId: string, since = 0) => `/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
  predictions: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/predictions`,
  leaderboard: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/leaderboard`,
  chat: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/chat`,
  ask: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/ask`,
  wsPath: (matchId: string, since = 0) =>
    `/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`,
} as const

export async function fetchMatches(signal?: AbortSignal): Promise<MatchSummary[]> {
  const { data } = await apiClient.get<MatchSummary[]>(MATCH_API_ENDPOINTS.matches, { signal })
  return data
}

export async function fetchBallsSince(
  matchId: string,
  since: number,
  signal?: AbortSignal,
): Promise<BallEvent[]> {
  const { data } = await apiClient.get<BallEvent[]>(MATCH_API_ENDPOINTS.balls(matchId, since), {
    signal,
  })
  return data
}

export async function submitPrediction(
  matchId: string,
  payload: { inningsNumber: 1 | 2; overNumber: number; bucket: PredictionBucket },
): Promise<OverPrediction> {
  const { data } = await apiClient.post<OverPrediction>(
    MATCH_API_ENDPOINTS.predictions(matchId),
    payload,
  )
  return data
}

export async function fetchLeaderboard(
  matchId: string,
  signal?: AbortSignal,
): Promise<LeaderboardEntry[]> {
  const { data } = await apiClient.get<LeaderboardEntry[]>(
    MATCH_API_ENDPOINTS.leaderboard(matchId),
    { signal },
  )
  return data
}

export async function postChatMessage(
  matchId: string,
  body: string,
): Promise<ChatMessageItem> {
  const { data } = await apiClient.post<ChatMessageItem>(MATCH_API_ENDPOINTS.chat(matchId), {
    message: body,
  })
  return data
}

export async function askMatchQuestion(
  matchId: string,
  question: string,
): Promise<AskAnswer> {
  const { data } = await apiClient.post<AskAnswer>(MATCH_API_ENDPOINTS.ask(matchId), {
    question,
  })
  return data
}

export type ScorecardPayload = {
  matchId: string
  innings: InningsScorecard[]
}
