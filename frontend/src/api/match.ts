import type {
  ApiAskResponse,
  ApiCommentaryEvent,
  ApiInningsSummary,
} from '../types/ask'
import type {
  ApiChatHistoryResponse,
  ApiChatMessage,
  SubmitChatRequest,
} from '../types/chat'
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
  PredictionReceipt,
  SubmitPredictionRequest,
} from '../types/prediction'
import { apiClient, type AppAxiosRequestConfig } from './client'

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
  chatHistory: (matchId: string, limit = 50) =>
    `/matches/${encodeURIComponent(matchId)}/chat?limit=${encodeURIComponent(String(limit))}`,
  commentary: (matchId: string, since = 0, limit = 50) =>
    `/matches/${encodeURIComponent(matchId)}/commentary?since=${encodeURIComponent(String(since))}&limit=${encodeURIComponent(String(limit))}`,
  ask: (matchId: string) => `/matches/${encodeURIComponent(matchId)}/ask`,
  inningsSummary: (matchId: string, innings: number, sessionId?: number | null) => {
    const base = `/matches/${encodeURIComponent(matchId)}/innings/${encodeURIComponent(String(innings))}/summary`
    return typeof sessionId === 'number' && sessionId > 0
      ? `${base}?sessionId=${encodeURIComponent(String(sessionId))}`
      : base
  },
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
): Promise<PredictionReceipt | PredictionHistoryItem | MyPredictionsResponse> {
  const { data } = await apiClient.post<
    PredictionReceipt | PredictionHistoryItem | MyPredictionsResponse
  >(MATCH_API_ENDPOINTS.predictions(matchId), payload)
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

export async function fetchChatHistory(
  matchId: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<ApiChatHistoryResponse> {
  const config: AppAxiosRequestConfig = { signal, skipAuthExpiry: true }
  const { data } = await apiClient.get<ApiChatHistoryResponse>(
    MATCH_API_ENDPOINTS.chatHistory(matchId, limit),
    config,
  )
  return data
}

export async function postChatMessage(
  matchId: string,
  payload: SubmitChatRequest,
): Promise<ApiChatMessage> {
  const config: AppAxiosRequestConfig = { skipAuthExpiry: true }
  const { data } = await apiClient.post<ApiChatMessage>(
    MATCH_API_ENDPOINTS.chat(matchId),
    payload,
    config,
  )
  return data
}

export async function fetchCommentary(
  matchId: string,
  since = 0,
  limit = 50,
  signal?: AbortSignal,
): Promise<ApiCommentaryEvent[]> {
  const config: AppAxiosRequestConfig = { signal, skipAuthExpiry: true }
  const { data } = await apiClient.get<{
    matchId?: string
    commentaries?: unknown[]
    commentary?: unknown[]
    items?: unknown[]
  } | unknown[]>(MATCH_API_ENDPOINTS.commentary(matchId, since, limit), config)

  const resolvedMatchId =
    !Array.isArray(data) && typeof data?.matchId === 'string' && data.matchId.length > 0
      ? data.matchId
      : matchId

  const rawList = Array.isArray(data)
    ? data
    : Array.isArray(data?.commentaries)
      ? data.commentaries
      : Array.isArray(data?.commentary)
        ? data.commentary
        : Array.isArray(data?.items)
          ? data.items
          : []

  return rawList.map((item) => ({
    type: 'commentary',
    matchId: resolvedMatchId,
    ...(item as object),
  })) as ApiCommentaryEvent[]
}

export async function askMatchQuestion(
  matchId: string,
  question: string,
): Promise<ApiAskResponse> {
  const config: AppAxiosRequestConfig = { skipAuthExpiry: true }
  const { data } = await apiClient.post<ApiAskResponse>(
    MATCH_API_ENDPOINTS.ask(matchId),
    { question },
    config,
  )
  return data
}

export async function fetchInningsSummary(
  matchId: string,
  innings: number,
  sessionId?: number | null,
  signal?: AbortSignal,
): Promise<ApiInningsSummary> {
  const config: AppAxiosRequestConfig = { signal, skipAuthExpiry: true }
  const { data } = await apiClient.get<ApiInningsSummary>(
    MATCH_API_ENDPOINTS.inningsSummary(matchId, innings, sessionId),
    config,
  )
  return data
}
