import type {
  ApiLeaderboardEntry,
  ApiLeaderboardResponse,
  ApiLeaderboardWsEvent,
} from '../../types/leaderboard'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value)
}

export function isApiLeaderboardEntry(value: unknown): value is ApiLeaderboardEntry {
  if (!isRecord(value)) return false
  if (!isFiniteInt(value.rank) || value.rank < 1) return false
  if (!isFiniteInt(value.userId) || value.userId < 1) return false
  if (typeof value.name !== 'string' || value.name.length === 0) return false
  if (!isFiniteInt(value.points) || value.points < 0) return false
  if (!isFiniteInt(value.correctPredictions) || value.correctPredictions < 0) return false
  if (!isFiniteInt(value.totalPredictions) || value.totalPredictions < 0) return false
  return true
}

export function isApiLeaderboardResponse(value: unknown): value is ApiLeaderboardResponse {
  if (!isRecord(value)) return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (value.sessionId !== null && !isFiniteInt(value.sessionId)) return false
  if (!Array.isArray(value.leaderboard) || !value.leaderboard.every(isApiLeaderboardEntry)) {
    return false
  }
  return true
}

export function isApiLeaderboardWsEvent(value: unknown): value is ApiLeaderboardWsEvent {
  if (!isRecord(value)) return false
  if (value.type !== 'leaderboard') return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (value.sessionId !== null && !isFiniteInt(value.sessionId)) return false
  if (!Array.isArray(value.leaderboard) || !value.leaderboard.every(isApiLeaderboardEntry)) {
    return false
  }
  return true
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function findCurrentUserEntry(
  entries: ApiLeaderboardEntry[],
  currentUserId: number | null,
): ApiLeaderboardEntry | null {
  if (currentUserId === null) return null
  return entries.find((entry) => entry.userId === currentUserId) ?? null
}

export function isSessionStale(
  currentSessionId: number | null,
  incomingSessionId: number | null,
): boolean {
  if (currentSessionId === null || incomingSessionId === null) return false
  return incomingSessionId < currentSessionId
}

export function sortLeaderboardEntries(entries: ApiLeaderboardEntry[]): ApiLeaderboardEntry[] {
  return [...entries].sort((a, b) => a.rank - b.rank || b.points - a.points || a.userId - b.userId)
}
