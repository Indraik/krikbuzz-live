import type { AskAnswer } from '../types/ask'
import type { ChatMessageItem } from '../types/chat'
import type { ApiLeaderboardResponse } from '../types/leaderboard'
import type {
  ApiBallEvent,
  ApiMatchSummary,
  ApiReplayResponse,
  ApiScorecardResponse,
} from '../types/match'
import type {
  MyPredictionsResponse,
  PredictionHistoryItem,
  SubmitPredictionRequest,
} from '../types/prediction'
import { apiClient } from './client'

export const DEFAULT_MATCH_ID = 'demo'

/**
 * Authoritative API paths matching docs/API.md and AGENTS.md.
 */
export const MATCH_API_ENDPOINTS = {
  matches: '/matches',
  scorecard: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/scorecard`,
  balls: (matchId: string, since = 0) =>
    `/matches/${encodeURIComponent(matchId)}/balls?since=${encodeURIComponent(String(since))}`,
  predictions: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/predictions`,
  myPredictions: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/predictions/me`,
  leaderboard: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/leaderboard`,
  chat: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/chat`,
  ask: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/ask`,
  wsPath: (matchId: string, since = 0) =>
    `/ws?matchId=${encodeURIComponent(matchId)}&since=${encodeURIComponent(String(since))}`,
} as const

export async function fetchMatches(signal?: AbortSignal): Promise<ApiMatchSummary[]> {
  const { data } = await apiClient.get<ApiMatchSummary[]>(MATCH_API_ENDPOINTS.matches, { signal })
  return data
}

export async function fetchMatchScorecard(
  matchId: string,
  signal?: AbortSignal,
): Promise<ApiScorecardResponse> {
  const { data } = await apiClient.get<ApiScorecardResponse>(
    MATCH_API_ENDPOINTS.scorecard(matchId),
    { signal },
  )
  return data
}

export async function fetchBallsSince(
  matchId: string,
  since: number,
  signal?: AbortSignal,
): Promise<ApiBallEvent[]> {
  const safeSince = Math.max(0, Math.floor(since))
  const { data } = await apiClient.get<ApiReplayResponse>(
    MATCH_API_ENDPOINTS.balls(matchId, safeSince),
    { signal },
  )
  if (!data || !Array.isArray(data.balls)) {
    throw new Error('Malformed replay response: expected { balls: [] }.')
  }
  return data.balls
}

export async function fetchMyPredictions(
  matchId: string,
  signal?: AbortSignal,
): Promise<MyPredictionsResponse> {
  const { data } = await apiClient.get<MyPredictionsResponse>(
    MATCH_API_ENDPOINTS.myPredictions(matchId),
    { signal },
  )
  return data
}

export async function submitPrediction(
  matchId: string,
  payload: SubmitPredictionRequest,
): Promise<PredictionHistoryItem | MyPredictionsResponse> {
  const { data } = await apiClient.post<PredictionHistoryItem | MyPredictionsResponse>(
    MATCH_API_ENDPOINTS.predictions(matchId),
    payload,
  )
  return data
}

export async function fetchLeaderboard(
  matchId: string,
  signal?: AbortSignal,
): Promise<ApiLeaderboardResponse> {
  const { data } = await apiClient.get<ApiLeaderboardResponse>(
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
